import { useState, useEffect, useId } from "react";
import { Link } from "@/lib/router-compat";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NotificationList } from "./NotificationList";

export function NotificationBell() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const bellChannelId = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  // Fetch notifications
  const notifications = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return [];
      
      const { data, error } = await supabase
        .from("user_notifications")
        .select("*")
        .eq("user_id", u.user.id)
        .order("created_at", { ascending: false })
        .limit(20);
      
      if (error) {
        console.error("Error fetching notifications:", error);
        return [];
      }
      return data || [];
    },
    staleTime: 15 * 1000,
    refetchOnWindowFocus: true,
    refetchInterval: 30 * 1000,
  });

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let active = true;
    supabase.auth.getUser().then(({ data: u }) => {
      if (!active || !u.user?.id) return;
      try {
        channel = supabase
          .channel(`notif-bell-${u.user.id}-${bellChannelId}`)
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "user_notifications", filter: `user_id=eq.${u.user.id}` },
            () => {
              qc.invalidateQueries({ queryKey: ["notifications"] });
              qc.invalidateQueries({ queryKey: ["vip-unclaimed-gifts"] });
            }
          )
          .subscribe();
      } catch {}
    });
    return () => {
      active = false;
      try {
        if (channel) supabase.removeChannel(channel);
      } catch {}
    };
  }, [qc, bellChannelId]);

  // Mark all as read with optimistic updates
  const markAllRead = useMutation({
    mutationFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      
      const { error } = await supabase
        .from("user_notifications")
        .update({ is_read: true })
        .eq("user_id", u.user.id)
        .eq("is_read", false);
      
      if (error) throw error;
    },
    onMutate: async () => {
      // Cancel outgoing refetches
      await qc.cancelQueries({ queryKey: ["notifications"] });

      // Snapshot the previous value
      const previousNotifications = qc.getQueryData(["notifications"]);

      // Optimistically update to mark all as read
      qc.setQueryData(["notifications"], (old: any) => {
        if (!old) return old;
        return old.map((n: any) => ({ ...n, is_read: true }));
      });

      return { previousNotifications };
    },
    onError: (err, variables, context) => {
      // Rollback on error
      if (context?.previousNotifications) {
        qc.setQueryData(["notifications"], context.previousNotifications);
      }
      toast.error("Failed to mark notifications as read");
    },
    onSuccess: () => {
      toast.success("All notifications marked as read");
    },
    onSettled: () => {
      // Always refetch after error or success
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const unreadCount = notifications.data?.filter((n) => !n.is_read).length || 0;

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <Badge 
              variant="destructive" 
              className="absolute -right-1 -top-1 h-5 min-w-5 rounded-full p-0 text-xs flex items-center justify-center"
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </Badge>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 p-0">
        <NotificationList
          notifications={(notifications.data || []).map((n) => ({ ...n, is_read: !!n.is_read })) as any}
          isLoading={notifications.isLoading}
          onMarkAllRead={() => markAllRead.mutate()}
          onClose={() => setOpen(false)}
          isMarkingRead={markAllRead.isPending}
        />
        <div className="border-t p-2">
          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            className="flex w-full items-center justify-center rounded-md px-3 py-2 text-xs font-medium text-violet-600 hover:bg-violet-500/10 transition-colors dark:text-violet-400"
          >
            View all notifications
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
