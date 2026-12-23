import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { buildTeamAttachments, mergeAttachments, stagesUsed, STAGE_FOLDER_NAMES, type PhotoStage, type TeamAttachment } from "./attachments.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface WorkItemUpdate {
  isConfirmed?: boolean;
  hasModification?: boolean;
  variation?: string;
}

interface DocumentUpload {
  name: string;
  url: string;
  type: string;
  certificate?: boolean; // filed under Certificates instead of Documents
}

interface UpdateJobRequest {
  teamId: string;
  teamName: string;
  jobId: string;
  languagePreference?: string; // User's language for translation
  updates: {
    status?: string;
    progress?: number;
    notes?: string;
    photos?: string[];
    videos?: string[];
    documents?: DocumentUpload[];
    photoStages?: Record<string, PhotoStage>; // photo URL -> before / after
    workItemUpdates?: Record<string, WorkItemUpdate>;
    isCompletion?: boolean; // Flag to indicate this is a job completion/sign-off
    isOngoing?: boolean; // Flag to mark job as ongoing/unfinished
    ongoingReason?: string; // Why the job is ongoing
    nonAccess?: { reason: string }; // Quick Non-Access log from team portal
  };
}


// Rate limiting configuration
interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();
// A team working through an address with 30 doors saves several times per door
const RATE_LIMIT_MAX_REQUESTS = 600; // updates per team per hour
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour

function checkRateLimit(teamId: string): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  let entry = rateLimitStore.get(teamId);
  
  // Clean up old entries
  for (const [key, e] of rateLimitStore.entries()) {
    if (e.resetAt < now) rateLimitStore.delete(key);
  }
  
  if (!entry || entry.resetAt < now) {
    entry = { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateLimitStore.set(teamId, entry);
    return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - 1, resetAt: entry.resetAt };
  }
  
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt };
  }
  
  entry.count++;
  return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - entry.count, resetAt: entry.resetAt };
}

// Translate text using Lovable AI
async function translateToEnglish(text: string, sourceLanguage: string): Promise<string> {
  if (!text || sourceLanguage === 'en') return text;
  
  const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
  if (!LOVABLE_API_KEY) {
    console.error('LOVABLE_API_KEY not configured, skipping translation');
    return text;
  }

  try {
    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          { 
            role: 'system', 
            content: `You are a professional translator. Translate the given text from ${sourceLanguage} to English accurately while preserving the meaning and tone. Return ONLY the translated text, nothing else. If the text is already in English, return it unchanged.`
          },
          { role: 'user', content: text }
        ],
        max_tokens: 2000,
      }),
    });

    if (!response.ok) {
      console.error('Translation API error:', response.status);
      return text;
    }

    const data = await response.json();
    const translated = data.choices?.[0]?.message?.content?.trim();
    return translated || text;
  } catch (error) {
    console.error('Translation error:', error);
    return text;
  }
}

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Only allow POST
    if (req.method !== "POST") {
      return new Response(
        JSON.stringify({ error: "Method not allowed" }),
        { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Parse request body
    let body: UpdateJobRequest;
    try {
      body = await req.json();
    } catch {
      return new Response(
        JSON.stringify({ error: "Invalid JSON body" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { teamId, teamName, jobId, languagePreference, updates } = body;

    // Rate limiting check (per team) - check early after parsing body
    if (teamId) {
      const rateLimit = checkRateLimit(teamId);
      
      if (!rateLimit.allowed) {
        const retryAfter = Math.ceil((rateLimit.resetAt - Date.now()) / 1000);
        console.log(`Rate limit exceeded for team: ${teamId}`);
        return new Response(
          JSON.stringify({ 
            error: "Too many requests. Please try again later.",
            retryAfterSeconds: retryAfter 
          }),
          { 
            status: 429, 
            headers: { 
              ...corsHeaders, 
              "Content-Type": "application/json",
              "Retry-After": String(retryAfter)
            } 
          }
        );
      }
    }

   
    console.log(`[update-team-job] Request received for job: ${jobId}`);
    console.log(`[update-team-job] Team: ${teamName} (${teamId})`);
    console.log(`[update-team-job] Photos count: ${updates?.photos?.length ?? 0}`);
    console.log(`[update-team-job] Videos count: ${updates?.videos?.length ?? 0}`);
    console.log(`[update-team-job] Documents count: ${updates?.documents?.length ?? 0}`);
    if (updates?.photos && updates.photos.length > 0) {
      console.log(`[update-team-job] Photo URLs:`, updates.photos.map((p: string) => p.startsWith('data:') ? 'base64' : p.substring(0, 100)));
    }

    // Validate input
    if (!teamId || !jobId) {
      return new Response(
        JSON.stringify({ error: "Team ID and job ID are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validate UUID format for jobId
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(jobId)) {
      return new Response(
        JSON.stringify({ error: "Invalid job ID format" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validate updates object
    if (!updates || typeof updates !== "object") {
      return new Response(
        JSON.stringify({ error: "Updates object is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validate individual update fields
    if (updates.status && typeof updates.status !== "string") {
      return new Response(
        JSON.stringify({ error: "Invalid status format" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (updates.progress !== undefined && (typeof updates.progress !== "number" || updates.progress < 0 || updates.progress > 100)) {
      return new Response(
        JSON.stringify({ error: "Progress must be a number between 0 and 100" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (updates.notes && typeof updates.notes !== "string") {
      return new Response(
        JSON.stringify({ error: "Invalid notes format" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Create Supabase client with service role key
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseServiceKey) {
      console.error("Missing Supabase configuration");
      return new Response(
        JSON.stringify({ error: "Server configuration error" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Verify the team exists and is active
    const { data: teamData, error: teamError } = await supabase
      .from("team_access_codes")
      .select("team_id, team_name, is_active")
      .eq("team_id", teamId)
      .eq("is_active", true)
      .maybeSingle();

    if (teamError || !teamData) {
      console.error("Team validation failed:", teamError?.message);
      return new Response(
        JSON.stringify({ error: "Invalid team session" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const canonicalTeamName = teamData.team_name;
    if (teamName && teamName !== canonicalTeamName) {
      console.warn(`Team name mismatch: provided "${teamName}", using canonical "${canonicalTeamName}"`);
    }

    // Verify the job belongs to this team (either as team or team2)
    const { data: job, error: jobError } = await supabase
      .from("jobs")
      .select("id, team, team2, work_items, attachments, progress_notes")
      .eq("id", jobId)
      .maybeSingle();

    if (jobError || !job) {
      console.error("Job not found:", jobError?.message);
      return new Response(
        JSON.stringify({ error: "Job not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check if team is assigned as either primary or secondary team
    const isAssignedTeam = job.team === canonicalTeamName || job.team2 === canonicalTeamName;
    if (!isAssignedTeam) {
      console.error("Team mismatch: job belongs to", job.team, "and", job.team2, "but request from", canonicalTeamName);
      return new Response(
        JSON.stringify({ error: "You don't have permission to update this job" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Build update object for jobs table
    const jobUpdates: Record<string, unknown> = {};
    const timestamp = new Date().toISOString();
    
    // Always set updated_at so realtime subscriptions and delta polling detect changes
    jobUpdates.updated_at = timestamp;
    
    if (updates.status) {
      jobUpdates.status = updates.status;
      // If status is 'complete', also set is_completed and completion_date
      if (updates.status === 'complete') {
        jobUpdates.is_completed = true;
        jobUpdates.completion_date = timestamp;
      }
    }
    
    if (updates.progress !== undefined) {
      jobUpdates.progress = updates.progress;
    }

    // Handle ongoing/unfinished flag and reason
    if (updates.isOngoing !== undefined) {
      jobUpdates.is_ongoing = updates.isOngoing;
      // Also update the ongoing reason
      if (updates.ongoingReason !== undefined) {
        // Translate ongoing reason to English if not already
        let reasonToSave = updates.ongoingReason;
        if (languagePreference && languagePreference !== 'en' && reasonToSave) {
          console.log(`Translating ongoing reason from ${languagePreference} to English`);
          reasonToSave = await translateToEnglish(updates.ongoingReason, languagePreference);
        }
        jobUpdates.ongoing_reason = reasonToSave;
      } else if (!updates.isOngoing) {
        // Clear reason if no longer ongoing
        jobUpdates.ongoing_reason = '';
      }
    }
    
    if (updates.notes !== undefined) {
      // Translate notes to English if user has a different language preference
      let notesToSave = updates.notes;
      if (languagePreference && languagePreference !== 'en' && notesToSave) {
        console.log(`Translating notes from ${languagePreference} to English`);
        notesToSave = await translateToEnglish(updates.notes, languagePreference);
        console.log('Notes translated successfully');
      }
      jobUpdates.progress_notes = notesToSave;
    }

    // Handle quick Non-Access log (flags job immediately for office / abortive cost claim)
    if (updates.nonAccess) {
      const rawReason = typeof updates.nonAccess.reason === "string" ? updates.nonAccess.reason.trim() : "";
      if (rawReason.length < 3) {
        return new Response(
          JSON.stringify({ error: "Please enter a short description of why access could not be gained." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      let reasonToSave = rawReason.slice(0, 2000);
      if (languagePreference && languagePreference !== 'en') {
        reasonToSave = await translateToEnglish(reasonToSave, languagePreference);
      }
      jobUpdates.status = 'non_access';
      jobUpdates.blocker_type = 'no_access';
      jobUpdates.blocker_notes = reasonToSave;
      jobUpdates.blocker_set_at = timestamp;
      const when = new Date(timestamp).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' });
      const nonAccessEntry = `--- NON ACCESS ---\nLogged by: ${canonicalTeamName}\nDate: ${when}\nReason: ${reasonToSave}`;
      const baseNotes = (typeof jobUpdates.progress_notes === 'string'
        ? jobUpdates.progress_notes
        : (job.progress_notes || '')).trim();
      jobUpdates.progress_notes = baseNotes ? `${baseNotes}\n\n${nonAccessEntry}` : nonAccessEntry;
    }

    // Handle work item updates - merge with existing work items
    let updatedWorkItems: Array<Record<string, unknown>> = [];
    if (updates.workItemUpdates && Object.keys(updates.workItemUpdates).length > 0) {
      // Use the work_items from the job we already fetched
      const workItems = (job.work_items as Array<Record<string, unknown>>) || [];
      updatedWorkItems = workItems.map((item) => {
        const itemId = item.id as string;
        const itemUpdate = updates.workItemUpdates?.[itemId];
        if (itemUpdate) {
          return {
            ...item,
            isConfirmed: itemUpdate.isConfirmed ?? item.isConfirmed,
            hasModification: itemUpdate.hasModification ?? item.hasModification,
            variation: itemUpdate.variation ?? item.variation,
            // Add metadata for tracking
            lastUpdatedBy: canonicalTeamName,
            lastUpdatedAt: timestamp,
          };
        }
        return item;
      });

      jobUpdates.work_items = updatedWorkItems;
      console.log(`Updated ${Object.keys(updates.workItemUpdates).length} work items for job ${jobId}`);
    }

    // Handle attachments - merge photos, videos, documents into the attachments array
    const existingAttachments = (job.attachments as TeamAttachment[]) || [];

    // Before / After photos: find (or create) the job's two photo folders
    const folderIds: Partial<Record<PhotoStage, string>> = {};
    const neededStages = stagesUsed(updates);
    if (neededStages.length > 0) {
      const { data: folders } = await supabase
        .from("photo_folders")
        .select("id, name")
        .eq("job_id", jobId);
      const existingFolders = folders || [];
      // A job with no folders yet gets both, exactly as the office screen creates them
      if (existingFolders.length === 0) {
        const { data: created, error: folderError } = await supabase
          .from("photo_folders")
          .insert((["before", "after"] as PhotoStage[]).map((stage, idx) => ({
            job_id: jobId, name: STAGE_FOLDER_NAMES[stage], sort_order: idx, created_by: canonicalTeamName,
          })))
          .select("id, name");
        if (folderError) console.error("Could not create photo folders:", folderError.message);
        existingFolders.push(...(created || []));
      }
      for (const stage of neededStages) {
        let folder = existingFolders.find((f: { name: string }) => f.name.trim().toLowerCase() === STAGE_FOLDER_NAMES[stage].toLowerCase());
        if (!folder) {
          const { data: one } = await supabase
            .from("photo_folders")
            .insert({ job_id: jobId, name: STAGE_FOLDER_NAMES[stage], sort_order: existingFolders.length, created_by: canonicalTeamName })
            .select("id, name")
            .maybeSingle();
          if (one) { existingFolders.push(one); folder = one; }
        }
        if (folder) folderIds[stage] = folder.id;
      }
    }

    const newAttachments = buildTeamAttachments(updates, { teamName: canonicalTeamName, timestamp, folderIds });
    const mergedAttachments = mergeAttachments(existingAttachments, newAttachments);
    if (mergedAttachments) {
      jobUpdates.attachments = mergedAttachments;
      console.log(`Added ${mergedAttachments.length - existingAttachments.length} new attachments to job ${jobId}`);
    }

    // Calculate sign-off stats
    const photosCount = updates.photos?.filter(p => !p.startsWith('data:'))?.length || 0;
    const videosCount = updates.videos?.filter(v => !v.startsWith('data:'))?.length || 0;
    const documentsCount = updates.documents?.filter(d => !d.url.startsWith('data:'))?.length || 0;
    const workItemsModified = updates.workItemUpdates 
      ? Object.values(updates.workItemUpdates).filter(u => u.hasModification).length 
      : 0;
    const workItemsTotal = updatedWorkItems.length || (job.work_items as Array<unknown>)?.length || 0;

    // If this is a job completion, add a completion record note and create admin notification
    if (updates.isCompletion || updates.status === 'complete') {
      const completionNote = `\n\n--- JOB SIGN-OFF ---\nCompleted by: ${canonicalTeamName}\nDate: ${new Date(timestamp).toLocaleString()}\nWork Items Reviewed: ${workItemsTotal}\nPhotos: ${photosCount}\nVideos: ${videosCount}\nDocuments: ${documentsCount}`;
      
      jobUpdates.progress_notes = (updates.notes || '') + completionNote;
      console.log(`Job ${jobId} signed off by team ${canonicalTeamName}`);

      // Get job details for notification
      const { data: jobDetails } = await supabase
        .from("jobs")
        .select("job_number, name, team, team2")
        .eq("id", jobId)
        .single();

      // Create sign-off notification for admin
      const { error: notifError } = await supabase
        .from("team_sign_off_notifications")
        .insert({
          job_id: jobId,
          job_number: jobDetails?.job_number || 'Unknown',
          job_name: jobDetails?.name || 'Unknown',
          team_id: teamId,
          team_name: canonicalTeamName,
          photos_count: photosCount,
          videos_count: videosCount,
          documents_count: documentsCount,
          work_items_modified: workItemsModified,
          work_items_total: workItemsTotal,
          progress_notes: updates.notes || null,
        });

      if (notifError) {
        console.error("Failed to create sign-off notification:", notifError.message);
        // Don't fail the request, just log
      } else {
        console.log(`Sign-off notification created for admin - job ${jobId}`);
      }

      // Record individual team sign-off in team_sign_offs table (upsert to handle re-signoffs)
      const { error: signOffError } = await supabase
        .from("team_sign_offs")
        .upsert({
          job_id: jobId,
          team_id: teamId,
          team_name: canonicalTeamName,
          signed_off_at: timestamp,
          photos_count: photosCount,
          videos_count: videosCount,
          documents_count: documentsCount,
          work_items_modified: workItemsModified,
          work_items_total: workItemsTotal,
          progress_notes: updates.notes || null,
        }, {
          onConflict: 'job_id,team_id',
        });

      if (signOffError) {
        console.error("Failed to record team sign-off:", signOffError.message);
        // Don't fail the request, just log
      } else {
        console.log(`Team sign-off recorded for ${canonicalTeamName} on job ${jobId}`);
      }

      // CRITICAL: Update the job FIRST before sending notifications
      // This prevents orphaned notifications if the job update fails
      if (Object.keys(jobUpdates).length > 0) {
        const { error: earlyUpdateError } = await supabase
          .from("jobs")
          .update(jobUpdates)
          .eq("id", jobId);

        if (earlyUpdateError) {
          console.error("Failed to update job during sign-off:", earlyUpdateError.message);
          return new Response(
            JSON.stringify({ error: "Failed to update job" }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        // Mark as already updated so we don't update again at the end
        jobUpdates._alreadyUpdated = true;
      }

      // Send push notifications to all Operations Managers about this sign-off
      try {
        // Get all Operations Managers
        const { data: opsManagers } = await supabase
          .from("team_access_codes")
          .select("team_id, team_name")
          .eq("is_ops_manager", true)
          .eq("is_active", true);

        if (opsManagers && opsManagers.length > 0) {
          console.log(`Notifying ${opsManagers.length} Operations Managers about sign-off`);
          
          const signOffTitle = `Sign-Off: ${canonicalTeamName}`;
          const signOffBody = `Job #${jobDetails?.job_number || 'Unknown'} - ${jobDetails?.name || 'Unknown'} signed off by ${canonicalTeamName}. Photos: ${photosCount}, Videos: ${videosCount}`;

          // Check if both teams have now signed off
          const { data: allSignOffs } = await supabase
            .from("team_sign_offs")
            .select("team_name")
            .eq("job_id", jobId);
          
          const signedOffTeams = (allSignOffs || []).map(s => s.team_name);
          const assignedTeams = [jobDetails?.team, jobDetails?.team2].filter(Boolean);
          const allTeamsSignedOff = assignedTeams.every(t => signedOffTeams.includes(t as string));

          // Send FCM notifications to each Operations Manager
          for (const opsMgr of opsManagers) {
            try {
              // Get topic for this ops manager
              const topicName = `team_${opsMgr.team_id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
              console.log(`Sending sign-off notification to Ops Manager topic: ${topicName}`);

              const FIREBASE_SERVICE_ACCOUNT = Deno.env.get("FIREBASE_SERVICE_ACCOUNT");
              if (FIREBASE_SERVICE_ACCOUNT) {
                const serviceAccount = JSON.parse(FIREBASE_SERVICE_ACCOUNT);
                const projectId = serviceAccount.project_id;

                // Get access token
                const now = Math.floor(Date.now() / 1000);
                const expiry = now + 3600;
                const header = { alg: "RS256", typ: "JWT" };
                const claimSet = {
                  iss: serviceAccount.client_email,
                  scope: "https://www.googleapis.com/auth/firebase.messaging",
                  aud: "https://oauth2.googleapis.com/token",
                  iat: now,
                  exp: expiry,
                };

                const base64url = (data: string) => btoa(data).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
                const headerB64 = base64url(JSON.stringify(header));
                const claimSetB64 = base64url(JSON.stringify(claimSet));
                const signatureInput = `${headerB64}.${claimSetB64}`;

                const pemContents = serviceAccount.private_key
                  .replace(/-----BEGIN PRIVATE KEY-----/, '')
                  .replace(/-----END PRIVATE KEY-----/, '')
                  .replace(/\n/g, '');
                
                const binaryKey = Uint8Array.from(atob(pemContents), c => c.charCodeAt(0));
                const cryptoKey = await crypto.subtle.importKey(
                  "pkcs8",
                  binaryKey,
                  { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
                  false,
                  ["sign"]
                );

                const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", cryptoKey, new TextEncoder().encode(signatureInput));
                const signatureB64 = base64url(String.fromCharCode(...new Uint8Array(signature)));
                const jwt = `${signatureInput}.${signatureB64}`;

                const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
                  method: "POST",
                  headers: { "Content-Type": "application/x-www-form-urlencoded" },
                  body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
                });

                if (tokenResponse.ok) {
                  const tokenData = await tokenResponse.json();
                  const accessToken = tokenData.access_token;

                  // Determine notification content
                  let notifTitle = signOffTitle;
                  let notifBody = signOffBody;
                  
                  if (allTeamsSignedOff && assignedTeams.length > 1) {
                    notifTitle = `✅ All Teams Signed Off`;
                    notifBody = `Job #${jobDetails?.job_number || 'Unknown'} - ${jobDetails?.name || 'Unknown'} - All assigned teams have signed off!`;
                  }

                  const message = {
                    message: {
                      topic: topicName,
                      notification: { title: notifTitle, body: notifBody },
                      android: {
                        priority: "high",
                        notification: { sound: "default", channel_id: "job_notifications" },
                      },
                      apns: {
                        headers: { "apns-priority": "10" },
                        payload: { aps: { sound: "default", badge: 1 } },
                      },
                      data: { 
                        jobId, 
                        jobNumber: jobDetails?.job_number || '', 
                        type: 'sign_off',
                        allTeamsSignedOff: String(allTeamsSignedOff),
                      },
                    },
                  };

                  const fcmResponse = await fetch(
                    `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
                    {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${accessToken}`,
                      },
                      body: JSON.stringify(message),
                    }
                  );

                  if (fcmResponse.ok) {
                    console.log(`Sign-off notification sent to Ops Manager: ${opsMgr.team_name}`);
                  } else {
                    console.error(`Failed to send to Ops Manager ${opsMgr.team_name}:`, await fcmResponse.text());
                  }
                }
              }
            } catch (opsError) {
              console.error(`Error notifying Ops Manager ${opsMgr.team_name}:`, opsError);
            }
          }
        }
      } catch (notifyError) {
        console.error("Failed to notify Operations Managers:", notifyError);
        // Don't fail the request
      }
    }

    // Update the job (skip if already updated during sign-off flow)
    if (Object.keys(jobUpdates).length > 0 && !(jobUpdates as any)._alreadyUpdated) {
      // Remove internal flag before sending to DB
      const cleanUpdates = { ...jobUpdates };
      delete (cleanUpdates as any)._alreadyUpdated;
      
      const { error: updateError } = await supabase
        .from("jobs")
        .update(cleanUpdates)
        .eq("id", jobId);

      if (updateError) {
        console.error("Failed to update job:", updateError.message);
        return new Response(
          JSON.stringify({ error: "Failed to update job" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Record the update in team_job_updates for audit trail
    const { error: recordError } = await supabase
      .from("team_job_updates")
      .insert({
        team_id: teamId,
        job_id: jobId,
        status: updates.status || null,
        progress: updates.progress || null,
        notes: updates.notes || null,
        photos: updates.photos?.filter(p => !p.startsWith('data:')) || null,
        updated_by: canonicalTeamName,
      });

    if (recordError) {
      console.error("Failed to record update:", recordError.message);
      // Don't fail the request, just log the error
    }

    console.log(`Job ${jobId} updated successfully by team ${canonicalTeamName}`);

    return new Response(
      JSON.stringify({ 
        success: true,
        teamName: canonicalTeamName,
        message: updates.isCompletion ? 'Job signed off and all data transferred' : 'Job updated successfully',
        // Everything now filed on the job, so the phone can keep showing it
        attachments: mergedAttachments ?? existingAttachments,
        summary: {
          workItemsUpdated: updates.workItemUpdates ? Object.keys(updates.workItemUpdates).length : 0,
          photosAdded: newAttachments.filter(a => a.type === 'image').length,
          videosAdded: newAttachments.filter(a => a.type === 'video').length,
          documentsAdded: newAttachments.filter(a => a.type === 'document').length,
          isComplete: updates.status === 'complete',
        }
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Unexpected error:", error);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
