export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      admin_personal_notes: {
        Row: {
          admin_name: string
          alert_date: string | null
          alert_dismissed: boolean
          category: string
          contract: string
          created_at: string
          id: string
          job_id: string | null
          note_text: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_name: string
          alert_date?: string | null
          alert_dismissed?: boolean
          category?: string
          contract?: string
          created_at?: string
          id?: string
          job_id?: string | null
          note_text: string
          updated_at?: string
        }
        Update: {
          admin_name?: string
          alert_date?: string | null
          alert_dismissed?: boolean
          category?: string
          contract?: string
          created_at?: string
          id?: string
          job_id?: string | null
          note_text?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_personal_notes_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_secure_access: {
        Row: {
          code_hash: string
          id: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code_hash?: string
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          created_at: string
          field_changed: string | null
          id: string
          metadata: Json | null
          new_value: string | null
          old_value: string | null
          record_id: string | null
          table_name: string
          user_email: string | null
          user_id: string | null
          user_role: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          field_changed?: string | null
          id?: string
          metadata?: Json | null
          new_value?: string | null
          old_value?: string | null
          record_id?: string | null
          table_name: string
          user_email?: string | null
          user_id?: string | null
          user_role?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          field_changed?: string | null
          id?: string
          metadata?: Json | null
          new_value?: string | null
          old_value?: string | null
          record_id?: string | null
          table_name?: string
          user_email?: string | null
          user_id?: string | null
          user_role?: string | null
        }
        Relationships: []
      }
      categories: {
        Row: {
          allows_sub_jobs: boolean
          color: string | null
          contract: string
          created_at: string
          id: string
          name: string
          slug: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          allows_sub_jobs?: boolean
          color?: string | null
          contract?: string
          created_at?: string
          id?: string
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          allows_sub_jobs?: boolean
          color?: string | null
          contract?: string
          created_at?: string
          id?: string
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      category_guidelines: {
        Row: {
          category_id: string
          content: string
          created_at: string
          id: string
          mobile_content: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category_id: string
          content?: string
          created_at?: string
          id?: string
          mobile_content?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category_id?: string
          content?: string
          created_at?: string
          id?: string
          mobile_content?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      command_events: {
        Row: {
          body: string | null
          category: string
          created_at: string
          created_by: string | null
          id: string
          job_id: string | null
          job_number: string | null
          kind: string
          metadata: NonNullable<Json>
          resolved_at: string | null
          severity: string
          team: string | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          id?: string
          job_id?: string | null
          job_number?: string | null
          kind: string
          metadata?: NonNullable<Json>
          resolved_at?: string | null
          severity?: string
          team?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          body?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          id?: string
          job_id?: string | null
          job_number?: string | null
          kind?: string
          metadata?: NonNullable<Json>
          resolved_at?: string | null
          severity?: string
          team?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      contact_history: {
        Row: {
          contact_date: string
          created_at: string
          created_by: string | null
          id: string
          job_id: string
          next_action: string | null
          next_action_date: string | null
          notes: string | null
          outcome: string
        }
        ComputedFields: never
        Insert: {
          contact_date?: string
          created_at?: string
          created_by?: string | null
          id?: string
          job_id: string
          next_action?: string | null
          next_action_date?: string | null
          notes?: string | null
          outcome: string
        }
        Update: {
          contact_date?: string
          created_at?: string
          created_by?: string | null
          id?: string
          job_id?: string
          next_action?: string | null
          next_action_date?: string | null
          notes?: string | null
          outcome?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_history_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      danni_notes: {
        Row: {
          alert_date: string | null
          alert_dismissed: boolean
          created_at: string
          id: string
          job_id: string | null
          note_text: string
          team_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alert_date?: string | null
          alert_dismissed?: boolean
          created_at?: string
          id?: string
          job_id?: string | null
          note_text?: string
          team_name?: string | null
          updated_at?: string
        }
        Update: {
          alert_date?: string | null
          alert_dismissed?: boolean
          created_at?: string
          id?: string
          job_id?: string | null
          note_text?: string
          team_name?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "danni_notes_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      eod_analyses: {
        Row: {
          completed_at: string | null
          content: Json | null
          contract: string
          created_at: string
          date_from: string | null
          date_to: string | null
          error: string | null
          id: string
          report_count: number
          report_ids: string[]
          requested_by: string | null
          status: string
          team_names: string[]
          title: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          content?: Json | null
          contract: string
          created_at?: string
          date_from?: string | null
          date_to?: string | null
          error?: string | null
          id?: string
          report_count?: number
          report_ids?: string[]
          requested_by?: string | null
          status?: string
          team_names?: string[]
          title?: string | null
        }
        Update: {
          completed_at?: string | null
          content?: Json | null
          contract?: string
          created_at?: string
          date_from?: string | null
          date_to?: string | null
          error?: string | null
          id?: string
          report_count?: number
          report_ids?: string[]
          requested_by?: string | null
          status?: string
          team_names?: string[]
          title?: string | null
        }
        Relationships: []
      }
      eod_reports: {
        Row: {
          contract: string
          created_at: string
          general_notes: string | null
          id: string
          job_notes: NonNullable<Json>
          jobs_completed: NonNullable<Json>
          jobs_open: NonNullable<Json>
          jobs_visited: NonNullable<Json>
          open_reasons: string | null
          operative_name: string | null
          productivity_ideas: string
          read_at: string | null
          read_by: string | null
          report_date: string
          signed_off_by: string | null
          submitted_at: string
          submitted_by: string | null
          team_id: string
          team_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contract?: string
          created_at?: string
          general_notes?: string | null
          id?: string
          job_notes?: NonNullable<Json>
          jobs_completed?: NonNullable<Json>
          jobs_open?: NonNullable<Json>
          jobs_visited?: NonNullable<Json>
          open_reasons?: string | null
          operative_name?: string | null
          productivity_ideas?: string
          read_at?: string | null
          read_by?: string | null
          report_date?: string
          signed_off_by?: string | null
          submitted_at?: string
          submitted_by?: string | null
          team_id: string
          team_name: string
          updated_at?: string
        }
        Update: {
          contract?: string
          created_at?: string
          general_notes?: string | null
          id?: string
          job_notes?: NonNullable<Json>
          jobs_completed?: NonNullable<Json>
          jobs_open?: NonNullable<Json>
          jobs_visited?: NonNullable<Json>
          open_reasons?: string | null
          operative_name?: string | null
          productivity_ideas?: string
          read_at?: string | null
          read_by?: string | null
          report_date?: string
          signed_off_by?: string | null
          submitted_at?: string
          submitted_by?: string | null
          team_id?: string
          team_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      geocode_cache: {
        Row: {
          address: string
          address_hash: string
          created_at: string
          geocode_error: boolean | null
          id: string
          lat: number | null
          lng: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address: string
          address_hash: string
          created_at?: string
          geocode_error?: boolean | null
          id?: string
          lat?: number | null
          lng?: number | null
          updated_at?: string
        }
        Update: {
          address?: string
          address_hash?: string
          created_at?: string
          geocode_error?: boolean | null
          id?: string
          lat?: number | null
          lng?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      job_admin_secure_notes: {
        Row: {
          author_name: string | null
          author_user_id: string | null
          created_at: string
          id: string
          job_id: string
          note_text: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string | null
          author_user_id?: string | null
          created_at?: string
          id?: string
          job_id: string
          note_text: string
          updated_at?: string
        }
        Update: {
          author_name?: string | null
          author_user_id?: string | null
          created_at?: string
          id?: string
          job_id?: string
          note_text?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_admin_secure_notes_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_control_records: {
        Row: {
          action_details: string
          assigned_to: string
          created_at: string
          created_by: string | null
          deadline: string | null
          id: string
          job_id: string
          next_action: string
          problem_description: string
          problem_type: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_details?: string
          assigned_to: string
          created_at?: string
          created_by?: string | null
          deadline?: string | null
          id?: string
          job_id: string
          next_action: string
          problem_description?: string
          problem_type: string
          status?: string
          updated_at?: string
        }
        Update: {
          action_details?: string
          assigned_to?: string
          created_at?: string
          created_by?: string | null
          deadline?: string | null
          id?: string
          job_id?: string
          next_action?: string
          problem_description?: string
          problem_type?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      job_external_assignees: {
        Row: {
          assigned_by: string | null
          assignment_notes: string | null
          created_at: string
          id: string
          job_id: string
          subcontractor_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          assignment_notes?: string | null
          created_at?: string
          id?: string
          job_id: string
          subcontractor_id: string
          updated_at?: string
        }
        Update: {
          assigned_by?: string | null
          assignment_notes?: string | null
          created_at?: string
          id?: string
          job_id?: string
          subcontractor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_external_assignees_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_external_assignees_subcontractor_id_fkey"
            columns: ["subcontractor_id"]
            isOneToOne: false
            referencedRelation: "subcontractors"
            referencedColumns: ["id"]
          },
        ]
      }
      job_field_versions: {
        Row: {
          change_kind: string
          changed_by: string | null
          changed_by_email: string | null
          changed_by_label: string | null
          chars_added: number
          chars_removed: number
          created_at: string
          field_name: string
          id: string
          job_id: string
          job_number: string | null
          new_value: string | null
          old_value: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          change_kind?: string
          changed_by?: string | null
          changed_by_email?: string | null
          changed_by_label?: string | null
          chars_added?: number
          chars_removed?: number
          created_at?: string
          field_name: string
          id?: string
          job_id: string
          job_number?: string | null
          new_value?: string | null
          old_value?: string | null
          version: number
        }
        Update: {
          change_kind?: string
          changed_by?: string | null
          changed_by_email?: string | null
          changed_by_label?: string | null
          chars_added?: number
          chars_removed?: number
          created_at?: string
          field_name?: string
          id?: string
          job_id?: string
          job_number?: string | null
          new_value?: string | null
          old_value?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "job_field_versions_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_sub_tasks: {
        Row: {
          assigned_team: string | null
          booked_date: string | null
          completion_date: string | null
          created_at: string
          created_by: string | null
          deadline_date: string | null
          description: string | null
          id: string
          notes: string | null
          parent_job_id: string
          photos: string[] | null
          portal_updated: boolean
          property_address: string | null
          signed_off: boolean
          status: string
          task_type: string
          tenant_name: string | null
          trade: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_team?: string | null
          booked_date?: string | null
          completion_date?: string | null
          created_at?: string
          created_by?: string | null
          deadline_date?: string | null
          description?: string | null
          id?: string
          notes?: string | null
          parent_job_id: string
          photos?: string[] | null
          portal_updated?: boolean
          property_address?: string | null
          signed_off?: boolean
          status?: string
          task_type?: string
          tenant_name?: string | null
          trade: string
          updated_at?: string
        }
        Update: {
          assigned_team?: string | null
          booked_date?: string | null
          completion_date?: string | null
          created_at?: string
          created_by?: string | null
          deadline_date?: string | null
          description?: string | null
          id?: string
          notes?: string | null
          parent_job_id?: string
          photos?: string[] | null
          portal_updated?: boolean
          property_address?: string | null
          signed_off?: boolean
          status?: string
          task_type?: string
          tenant_name?: string | null
          trade?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_sub_tasks_parent_job_id_fkey"
            columns: ["parent_job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_upload_batches: {
        Row: {
          category_id: string | null
          contract: string
          created_at: string
          created_by: string | null
          created_by_email: string | null
          id: string
          kind: string
          label: string
          undone_at: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          contract: string
          created_at?: string
          created_by?: string | null
          created_by_email?: string | null
          id?: string
          kind?: string
          label?: string
          undone_at?: string | null
        }
        Update: {
          category_id?: string | null
          contract?: string
          created_at?: string
          created_by?: string | null
          created_by_email?: string | null
          id?: string
          kind?: string
          label?: string
          undone_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_upload_batches_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          additional_works: Json | null
          address: string | null
          attachments: Json | null
          blocker_chase_date: string | null
          blocker_notes: string | null
          blocker_set_at: string | null
          blocker_type: string | null
          booked_date: string | null
          booking_notes: string | null
          category_id: string | null
          completion_date: string | null
          contract: string
          costs: Json | null
          created_at: string
          date_issued: string | null
          deleted_at: string | null
          description: string | null
          expected_completion_date: string | null
          fan_info: Json | null
          fire_door_info: Json | null
          flooring_info: Json | null
          id: string
          insulation_info: Json | null
          is_completed: boolean | null
          is_flexible_booking: boolean
          is_ongoing: boolean
          is_variation: boolean
          job_number: string
          linked_fan_job_id: string | null
          linked_fire_door_job_id: string | null
          linked_flooring_job_id: string | null
          linked_insulation_job_id: string | null
          linked_roofing_job_id: string | null
          list_position: number | null
          name: string
          ongoing_reason: string | null
          parent_job_id: string | null
          phone_number: string | null
          private_notes: string | null
          progress: number | null
          progress_notes: string | null
          refer_back: boolean
          refer_back_date: string | null
          refer_back_reason: string | null
          roofing_info: Json | null
          scheduled_trades: Json | null
          start_date: string | null
          status: string | null
          summary_of_works: string | null
          team: string | null
          team2: string | null
          tenant_signature_name: string | null
          tenant_signature_signed_at: string | null
          tenant_signature_url: string | null
          updated_at: string
          upload_batch_id: string | null
          work_items: Json | null
        }
        ComputedFields: never
        Insert: {
          additional_works?: Json | null
          address?: string | null
          attachments?: Json | null
          blocker_chase_date?: string | null
          blocker_notes?: string | null
          blocker_set_at?: string | null
          blocker_type?: string | null
          booked_date?: string | null
          booking_notes?: string | null
          category_id?: string | null
          completion_date?: string | null
          contract?: string
          costs?: Json | null
          created_at?: string
          date_issued?: string | null
          deleted_at?: string | null
          description?: string | null
          expected_completion_date?: string | null
          fan_info?: Json | null
          fire_door_info?: Json | null
          flooring_info?: Json | null
          id?: string
          insulation_info?: Json | null
          is_completed?: boolean | null
          is_flexible_booking?: boolean
          is_ongoing?: boolean
          is_variation?: boolean
          job_number: string
          linked_fan_job_id?: string | null
          linked_fire_door_job_id?: string | null
          linked_flooring_job_id?: string | null
          linked_insulation_job_id?: string | null
          linked_roofing_job_id?: string | null
          list_position?: number | null
          name: string
          ongoing_reason?: string | null
          parent_job_id?: string | null
          phone_number?: string | null
          private_notes?: string | null
          progress?: number | null
          progress_notes?: string | null
          refer_back?: boolean
          refer_back_date?: string | null
          refer_back_reason?: string | null
          roofing_info?: Json | null
          scheduled_trades?: Json | null
          start_date?: string | null
          status?: string | null
          summary_of_works?: string | null
          team?: string | null
          team2?: string | null
          tenant_signature_name?: string | null
          tenant_signature_signed_at?: string | null
          tenant_signature_url?: string | null
          updated_at?: string
          upload_batch_id?: string | null
          work_items?: Json | null
        }
        Update: {
          additional_works?: Json | null
          address?: string | null
          attachments?: Json | null
          blocker_chase_date?: string | null
          blocker_notes?: string | null
          blocker_set_at?: string | null
          blocker_type?: string | null
          booked_date?: string | null
          booking_notes?: string | null
          category_id?: string | null
          completion_date?: string | null
          contract?: string
          costs?: Json | null
          created_at?: string
          date_issued?: string | null
          deleted_at?: string | null
          description?: string | null
          expected_completion_date?: string | null
          fan_info?: Json | null
          fire_door_info?: Json | null
          flooring_info?: Json | null
          id?: string
          insulation_info?: Json | null
          is_completed?: boolean | null
          is_flexible_booking?: boolean
          is_ongoing?: boolean
          is_variation?: boolean
          job_number?: string
          linked_fan_job_id?: string | null
          linked_fire_door_job_id?: string | null
          linked_flooring_job_id?: string | null
          linked_insulation_job_id?: string | null
          linked_roofing_job_id?: string | null
          list_position?: number | null
          name?: string
          ongoing_reason?: string | null
          parent_job_id?: string | null
          phone_number?: string | null
          private_notes?: string | null
          progress?: number | null
          progress_notes?: string | null
          refer_back?: boolean
          refer_back_date?: string | null
          refer_back_reason?: string | null
          roofing_info?: Json | null
          scheduled_trades?: Json | null
          start_date?: string | null
          status?: string | null
          summary_of_works?: string | null
          team?: string | null
          team2?: string | null
          tenant_signature_name?: string | null
          tenant_signature_signed_at?: string | null
          tenant_signature_url?: string | null
          updated_at?: string
          upload_batch_id?: string | null
          work_items?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "jobs_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_linked_fan_job_id_fkey"
            columns: ["linked_fan_job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_parent_job_id_fkey"
            columns: ["parent_job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_upload_batch_id_fkey"
            columns: ["upload_batch_id"]
            isOneToOne: false
            referencedRelation: "job_upload_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      materials_reports: {
        Row: {
          created_at: string
          created_by: string | null
          filters: NonNullable<Json>
          id: string
          job_count: number
          job_ids: string[]
          report_data: NonNullable<Json>
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          filters?: NonNullable<Json>
          id?: string
          job_count?: number
          job_ids?: string[]
          report_data?: NonNullable<Json>
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          filters?: NonNullable<Json>
          id?: string
          job_count?: number
          job_ids?: string[]
          report_data?: NonNullable<Json>
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      notification_history: {
        Row: {
          created_at: string
          id: string
          job_id: string | null
          job_number: string
          message: string
          sent_via: string
          status: string
          team_name: string
          whatsapp_number: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          job_id?: string | null
          job_number: string
          message: string
          sent_via?: string
          status?: string
          team_name: string
          whatsapp_number?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string | null
          job_number?: string
          message?: string
          sent_via?: string
          status?: string
          team_name?: string
          whatsapp_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_history_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      offline_sync_queue: {
        Row: {
          action_type: string
          created_at: string
          id: string
          payload: NonNullable<Json>
          synced: boolean
          synced_at: string | null
          team_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          synced?: boolean
          synced_at?: string | null
          team_id: string
        }
        Update: {
          action_type?: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          synced?: boolean
          synced_at?: string | null
          team_id?: string
        }
        Relationships: []
      }
      ops_manager_notes: {
        Row: {
          category: string | null
          contract: string
          created_at: string
          created_by: string
          created_by_name: string
          enhanced_text: string
          id: string
          is_resolved: boolean
          job_id: string | null
          job_number: string | null
          original_audio_url: string | null
          resolved_at: string | null
          team_association: string | null
          title: string
          transcribed_text: string
          updated_at: string
          urgency: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          contract?: string
          created_at?: string
          created_by: string
          created_by_name: string
          enhanced_text: string
          id?: string
          is_resolved?: boolean
          job_id?: string | null
          job_number?: string | null
          original_audio_url?: string | null
          resolved_at?: string | null
          team_association?: string | null
          title: string
          transcribed_text: string
          updated_at?: string
          urgency?: string
        }
        Update: {
          category?: string | null
          contract?: string
          created_at?: string
          created_by?: string
          created_by_name?: string
          enhanced_text?: string
          id?: string
          is_resolved?: boolean
          job_id?: string | null
          job_number?: string | null
          original_audio_url?: string | null
          resolved_at?: string | null
          team_association?: string | null
          title?: string
          transcribed_text?: string
          updated_at?: string
          urgency?: string
        }
        Relationships: [
          {
            foreignKeyName: "ops_manager_notes_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      photo_folders: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          job_id: string
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          job_id: string
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          job_id?: string
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "photo_folders_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      progressor_access_codes: {
        Row: {
          code: string
          created_at: string
          display_name: string
          email: string
          id: string
          is_active: boolean
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          display_name: string
          email: string
          id?: string
          is_active?: boolean
        }
        Update: {
          code?: string
          created_at?: string
          display_name?: string
          email?: string
          id?: string
          is_active?: boolean
        }
        Relationships: []
      }
      progressor_diary_entries: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_done: boolean
          job_id: string | null
          notes: string
          notified: boolean
          notify_at: string | null
          notify_enabled: boolean
          scheduled_at: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_done?: boolean
          job_id?: string | null
          notes?: string
          notified?: boolean
          notify_at?: string | null
          notify_enabled?: boolean
          scheduled_at: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_done?: boolean
          job_id?: string | null
          notes?: string
          notified?: boolean
          notify_at?: string | null
          notify_enabled?: boolean
          scheduled_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      progressor_team_codes: {
        Row: {
          access_code: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          team_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_code: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          team_name: string
          updated_at?: string
        }
        Update: {
          access_code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          team_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      progressor_todos: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          custom_text: string | null
          id: string
          is_completed: boolean
          is_custom: boolean
          job_id: string
          label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          custom_text?: string | null
          id?: string
          is_completed?: boolean
          is_custom?: boolean
          job_id: string
          label: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          custom_text?: string | null
          id?: string
          is_completed?: boolean
          is_custom?: boolean
          job_id?: string
          label?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "progressor_todos_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      roadmap_items: {
        Row: {
          assigned_team: string | null
          collapsed: boolean
          color: string
          created_at: string
          depends_on: string | null
          end_date: string
          id: string
          is_milestone: boolean
          label: string
          last_notified_at: string | null
          notes: string
          notify_lead_minutes: number
          notify_on_end: boolean
          notify_on_start: boolean
          parent_id: string | null
          progress: number
          roadmap_id: string
          sort_order: number
          start_date: string
          symbol: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_team?: string | null
          collapsed?: boolean
          color?: string
          created_at?: string
          depends_on?: string | null
          end_date: string
          id?: string
          is_milestone?: boolean
          label: string
          last_notified_at?: string | null
          notes?: string
          notify_lead_minutes?: number
          notify_on_end?: boolean
          notify_on_start?: boolean
          parent_id?: string | null
          progress?: number
          roadmap_id: string
          sort_order?: number
          start_date: string
          symbol?: string | null
          updated_at?: string
        }
        Update: {
          assigned_team?: string | null
          collapsed?: boolean
          color?: string
          created_at?: string
          depends_on?: string | null
          end_date?: string
          id?: string
          is_milestone?: boolean
          label?: string
          last_notified_at?: string | null
          notes?: string
          notify_lead_minutes?: number
          notify_on_end?: boolean
          notify_on_start?: boolean
          parent_id?: string | null
          progress?: number
          roadmap_id?: string
          sort_order?: number
          start_date?: string
          symbol?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roadmap_items_depends_on_fkey"
            columns: ["depends_on"]
            isOneToOne: false
            referencedRelation: "roadmap_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roadmap_items_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "roadmap_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roadmap_items_roadmap_id_fkey"
            columns: ["roadmap_id"]
            isOneToOne: false
            referencedRelation: "roadmaps"
            referencedColumns: ["id"]
          },
        ]
      }
      roadmaps: {
        Row: {
          category_id: string | null
          created_at: string
          created_by: string | null
          end_date: string
          id: string
          job_id: string | null
          name: string
          notes: string
          start_date: string
          time_unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          end_date: string
          id?: string
          job_id?: string | null
          name: string
          notes?: string
          start_date: string
          time_unit?: string
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          end_date?: string
          id?: string
          job_id?: string | null
          name?: string
          notes?: string
          start_date?: string
          time_unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roadmaps_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      sor_code_books: {
        Row: {
          code_count: number
          created_at: string
          error_message: string | null
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          status: string
          updated_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          code_count?: number
          created_at?: string
          error_message?: string | null
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          status?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          code_count?: number
          created_at?: string
          error_message?: string | null
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          status?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      sor_code_entries: {
        Row: {
          book_id: string
          category: string | null
          code: string
          cost: number
          created_at: string
          description: string
          id: string
          keywords: string[] | null
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          book_id: string
          category?: string | null
          code: string
          cost?: number
          created_at?: string
          description: string
          id?: string
          keywords?: string[] | null
          unit?: string | null
        }
        Update: {
          book_id?: string
          category?: string | null
          code?: string
          cost?: number
          created_at?: string
          description?: string
          id?: string
          keywords?: string[] | null
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sor_code_entries_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "sor_code_books"
            referencedColumns: ["id"]
          },
        ]
      }
      sor_match_feedback: {
        Row: {
          confidence: number | null
          created_at: string
          feedback_scope: string
          id: string
          line_description: string | null
          note: string | null
          rating: string
          rationale: string | null
          sor_code: string | null
          source_description: string
          tier: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          confidence?: number | null
          created_at?: string
          feedback_scope?: string
          id?: string
          line_description?: string | null
          note?: string | null
          rating: string
          rationale?: string | null
          sor_code?: string | null
          source_description: string
          tier?: string | null
          user_id?: string | null
        }
        Update: {
          confidence?: number | null
          created_at?: string
          feedback_scope?: string
          id?: string
          line_description?: string | null
          note?: string | null
          rating?: string
          rationale?: string | null
          sor_code?: string | null
          source_description?: string
          tier?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      subcontractors: {
        Row: {
          company: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          phone: string | null
          trade: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          trade?: string | null
          updated_at?: string
        }
        Update: {
          company?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          trade?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      team_access_codes: {
        Row: {
          access_code: string
          created_at: string
          id: string
          is_active: boolean
          is_ops_manager: boolean
          language_preference: string | null
          team_id: string
          team_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_code: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_ops_manager?: boolean
          language_preference?: string | null
          team_id: string
          team_name: string
          updated_at?: string
        }
        Update: {
          access_code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_ops_manager?: boolean
          language_preference?: string | null
          team_id?: string
          team_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      team_availability: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          reason: string | null
          team_id: string
          unavailable_date: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          reason?: string | null
          team_id: string
          unavailable_date: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          reason?: string | null
          team_id?: string
          unavailable_date?: string
        }
        Relationships: []
      }
      team_fcm_tokens: {
        Row: {
          created_at: string
          fcm_token: string
          id: string
          platform: string | null
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fcm_token: string
          id?: string
          platform?: string | null
          team_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          fcm_token?: string
          id?: string
          platform?: string | null
          team_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      team_job_updates: {
        Row: {
          created_at: string
          id: string
          job_id: string
          notes: string | null
          photos: string[] | null
          progress: number | null
          status: string | null
          synced_at: string | null
          team_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          job_id: string
          notes?: string | null
          photos?: string[] | null
          progress?: number | null
          status?: string | null
          synced_at?: string | null
          team_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string
          notes?: string | null
          photos?: string[] | null
          progress?: number | null
          status?: string | null
          synced_at?: string | null
          team_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_job_updates_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      team_messages: {
        Row: {
          audio_url: string | null
          created_at: string
          id: string
          is_read: boolean
          message_text: string | null
          message_type: string
          read_at: string | null
          sender_name: string
          team_id: string
          team_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audio_url?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          message_text?: string | null
          message_type?: string
          read_at?: string | null
          sender_name?: string
          team_id: string
          team_name: string
          updated_at?: string
        }
        Update: {
          audio_url?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          message_text?: string | null
          message_type?: string
          read_at?: string | null
          sender_name?: string
          team_id?: string
          team_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      team_notification_settings: {
        Row: {
          category_id: string | null
          color: string | null
          created_at: string
          id: string
          is_custom: boolean | null
          is_paused: boolean
          team_id: string
          team_name: string
          team_type: string | null
          updated_at: string
          whatsapp_group: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          color?: string | null
          created_at?: string
          id?: string
          is_custom?: boolean | null
          is_paused?: boolean
          team_id: string
          team_name: string
          team_type?: string | null
          updated_at?: string
          whatsapp_group?: string | null
        }
        Update: {
          category_id?: string | null
          color?: string | null
          created_at?: string
          id?: string
          is_custom?: boolean | null
          is_paused?: boolean
          team_id?: string
          team_name?: string
          team_type?: string | null
          updated_at?: string
          whatsapp_group?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_notification_settings_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      team_push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          team_id: string
          updated_at?: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          team_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      team_sign_off_notifications: {
        Row: {
          created_at: string
          documents_count: number
          id: string
          is_read: boolean
          job_id: string
          job_name: string
          job_number: string
          photos_count: number
          progress_notes: string | null
          team_id: string
          team_name: string
          videos_count: number
          work_items_modified: number
          work_items_total: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          documents_count?: number
          id?: string
          is_read?: boolean
          job_id: string
          job_name: string
          job_number: string
          photos_count?: number
          progress_notes?: string | null
          team_id: string
          team_name: string
          videos_count?: number
          work_items_modified?: number
          work_items_total?: number
        }
        Update: {
          created_at?: string
          documents_count?: number
          id?: string
          is_read?: boolean
          job_id?: string
          job_name?: string
          job_number?: string
          photos_count?: number
          progress_notes?: string | null
          team_id?: string
          team_name?: string
          videos_count?: number
          work_items_modified?: number
          work_items_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "team_sign_off_notifications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      team_sign_offs: {
        Row: {
          admin_user_id: string | null
          created_at: string
          documents_count: number
          external_assignee_id: string | null
          id: string
          job_id: string
          on_behalf_of: string
          override_reason: string | null
          photos_count: number
          progress_notes: string | null
          signed_off_at: string
          signed_off_by_admin: boolean
          team_id: string
          team_name: string
          videos_count: number
          work_items_modified: number
          work_items_total: number
        }
        ComputedFields: never
        Insert: {
          admin_user_id?: string | null
          created_at?: string
          documents_count?: number
          external_assignee_id?: string | null
          id?: string
          job_id: string
          on_behalf_of?: string
          override_reason?: string | null
          photos_count?: number
          progress_notes?: string | null
          signed_off_at?: string
          signed_off_by_admin?: boolean
          team_id: string
          team_name: string
          videos_count?: number
          work_items_modified?: number
          work_items_total?: number
        }
        Update: {
          admin_user_id?: string | null
          created_at?: string
          documents_count?: number
          external_assignee_id?: string | null
          id?: string
          job_id?: string
          on_behalf_of?: string
          override_reason?: string | null
          photos_count?: number
          progress_notes?: string | null
          signed_off_at?: string
          signed_off_by_admin?: boolean
          team_id?: string
          team_name?: string
          videos_count?: number
          work_items_modified?: number
          work_items_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "team_sign_offs_external_assignee_id_fkey"
            columns: ["external_assignee_id"]
            isOneToOne: false
            referencedRelation: "job_external_assignees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_sign_offs_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      team_skills: {
        Row: {
          created_at: string
          id: string
          max_daily_jobs: number
          notes: string
          proficiency_level: string
          skills: string[]
          strengths: string
          team_id: string
          team_name: string
          updated_at: string
          weaknesses: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          max_daily_jobs?: number
          notes?: string
          proficiency_level?: string
          skills?: string[]
          strengths?: string
          team_id: string
          team_name: string
          updated_at?: string
          weaknesses?: string
        }
        Update: {
          created_at?: string
          id?: string
          max_daily_jobs?: number
          notes?: string
          proficiency_level?: string
          skills?: string[]
          strengths?: string
          team_id?: string
          team_name?: string
          updated_at?: string
          weaknesses?: string
        }
        Relationships: []
      }
      tester_section_permissions: {
        Row: {
          enabled: boolean
          section_key: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          section_key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enabled?: boolean
          section_key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      trade_companies: {
        Row: {
          contact_name: string | null
          created_at: string
          email: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          phone: string | null
          trade: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          trade: string
          updated_at?: string
        }
        Update: {
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          trade?: string
          updated_at?: string
        }
        Relationships: []
      }
      trade_types: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      bulk_update_job_teams: { Args: { _changes: Json }; Returns: number }
      derive_job_completion_state: {
        Args: { _job_id: string }
        Returns: string
      }
      has_admin_access: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_job_progressor: { Args: { _user_id: string }; Returns: boolean }
      is_tester: { Args: { _user_id: string }; Returns: boolean }
      is_valid_team_id: { Args: { _team_id: string }; Returns: boolean }
      is_viewer: { Args: { _user_id: string }; Returns: boolean }
      list_job_uploads: {
        Args: { _contract: string; _limit?: number }
        Returns: {
          category_id: string
          created_at: string
          created_by_email: string
          first_address: string
          first_job_number: string
          id: string
          job_count: number
          kind: string
          label: string
          main_count: number
          touched_count: number
        }[]
      }
      move_job_upload: {
        Args: { _batch_id: string; _category_id: string }
        Returns: number
      }
      undo_job_upload: { Args: { _batch_id: string }; Returns: number }
    }
    Enums: {
      app_role: "admin" | "team_member" | "viewer" | "job_progressor" | "tester"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "team_member", "viewer", "job_progressor", "tester"],
    },
  },
} as const
