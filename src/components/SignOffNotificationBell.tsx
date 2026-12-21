import { useState, useEffect, useRef } from 'react';
import { Bell, CheckCircle2, Image, Video, FileText, Wrench, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { getActiveContract } from '@/lib/contract';
import { supabase } from '@/integrations/supabase/client';
import { formatDistanceToNow } from 'date-fns';

interface SignOffNotification {
  id: string;
  job_id: string;
  job_number: string;
  job_name: string;
  team_name: string;
  photos_count: number;
  videos_count: number;
  documents_count: number;
  work_items_modified: number;
  work_items_total: number;
  progress_notes: string | null;
  is_read: boolean;
  created_at: string;
}

interface SignOffNotificationBellProps {
  onJobClick?: (jobId: string) => void;
}

// Create audio context for notification sound
const playNotificationSound = () => {
  try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.frequency.value = 800;
    oscillator.type = 'sine';
    
    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.3);
    
    // Play second tone for "ding-dong" effect
    setTimeout(() => {
      const oscillator2 = audioContext.createOscillator();
      const gainNode2 = audioContext.createGain();
      
      oscillator2.connect(gainNode2);
      gainNode2.connect(audioContext.destination);
      
      oscillator2.frequency.value = 600;
      oscillator2.type = 'sine';
      
      gainNode2.gain.setValueAtTime(0.3, audioContext.currentTime);
      gainNode2.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.4);
      
      oscillator2.start(audioContext.currentTime);
      oscillator2.stop(audioContext.currentTime + 0.4);
    }, 150);
  } catch (error) {
    console.log('Could not play notification sound:', error);
  }
};

export const SignOffNotificationBell = ({ onJobClick }: SignOffNotificationBellProps) => {
  const [notifications, setNotifications] = useState<SignOffNotification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const lastNotificationCount = useRef<number>(0);

  const unreadCount = notifications.filter(n => !n.is_read).length;

  const fetchNotifications = async (playSound = false) => {
    try {
      const { data, error } = await supabase
        .from('team_sign_off_notifications')
        // only sign-offs for jobs in the contract on screen
        .select('*, jobs!inner(contract)')
        .eq('jobs.contract', getActiveContract())
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) throw error;
      
      const newNotifications = (data as SignOffNotification[]) || [];
      
      // Play sound if new notification arrived (after initial load)
      if (playSound && newNotifications.length > lastNotificationCount.current) {
        playNotificationSound();
      }
      
      lastNotificationCount.current = newNotifications.length;
      setNotifications(newNotifications);
    } catch (error) {
      console.error('Failed to fetch sign-off notifications:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications(false);

    // Subscribe to new notifications
    const channel = supabase
      .channel('sign-off-notifications')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'team_sign_off_notifications',
        },
        () => {
          fetchNotifications(true); // Play sound on new notification
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const markAsRead = async (id: string) => {
    try {
      await supabase
        .from('team_sign_off_notifications')
        .update({ is_read: true })
        .eq('id', id);

      setNotifications(prev =>
        prev.map(n => (n.id === id ? { ...n, is_read: true } : n))
      );
    } catch (error) {
      console.error('Failed to mark notification as read:', error);
    }
  };

  const markAllAsRead = async () => {
    try {
      const unreadIds = notifications.filter(n => !n.is_read).map(n => n.id);
      if (unreadIds.length === 0) return;

      await supabase
        .from('team_sign_off_notifications')
        .update({ is_read: true })
        .in('id', unreadIds);

      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    } catch (error) {
      console.error('Failed to mark all as read:', error);
    }
  };

  const handleNotificationClick = (notification: SignOffNotification) => {
    if (!notification.is_read) {
      markAsRead(notification.id);
    }
    if (onJobClick) {
      onJobClick(notification.job_id);
    }
    setIsOpen(false);
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs bg-destructive text-destructive-foreground rounded-full">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-0" align="end">
        <div className="flex items-center justify-between p-3 border-b">
          <h3 className="font-semibold text-sm flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-success" />
            Team Sign-Offs
          </h3>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="text-xs h-7"
              onClick={markAllAsRead}
            >
              <Check className="h-3 w-3 mr-1" />
              Mark all read
            </Button>
          )}
        </div>

        <div className="max-h-96 overflow-y-auto">
          {isLoading ? (
            <div className="p-4 text-center text-muted-foreground text-sm">
              Loading...
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-4 text-center text-muted-foreground text-sm">
              No sign-off notifications yet
            </div>
          ) : (
            <div className="divide-y">
              {notifications.map(notification => (
                <div
                  key={notification.id}
                  onClick={() => handleNotificationClick(notification)}
                  className={`p-3 cursor-pointer transition-colors hover:bg-muted/50 ${
                    !notification.is_read ? 'bg-primary/5' : ''
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <div
                      className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${
                        notification.is_read ? 'bg-muted' : 'bg-success'
                      }`}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium text-sm truncate">
                          {notification.job_name}
                        </p>
                        <span className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDistanceToNow(new Date(notification.created_at), {
                            addSuffix: true,
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground font-mono">
                        {notification.job_number}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Signed off by{' '}
                        <span className="font-medium text-foreground">
                          {notification.team_name}
                        </span>
                      </p>

                      {/* Summary badges */}
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {notification.photos_count > 0 && (
                          <Badge variant="secondary" className="text-xs gap-1">
                            <Image className="h-3 w-3" />
                            {notification.photos_count}
                          </Badge>
                        )}
                        {notification.videos_count > 0 && (
                          <Badge variant="secondary" className="text-xs gap-1">
                            <Video className="h-3 w-3" />
                            {notification.videos_count}
                          </Badge>
                        )}
                        {notification.documents_count > 0 && (
                          <Badge variant="secondary" className="text-xs gap-1">
                            <FileText className="h-3 w-3" />
                            {notification.documents_count}
                          </Badge>
                        )}
                        {notification.work_items_modified > 0 && (
                          <Badge
                            variant="outline"
                            className="text-xs gap-1 text-amber-600 border-amber-600"
                          >
                            <Wrench className="h-3 w-3" />
                            {notification.work_items_modified} modified
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};
