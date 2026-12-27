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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      achievements: {
        Row: {
          badge_color: string | null
          category: string
          created_at: string
          description: string | null
          icon: string | null
          id: string
          is_active: boolean
          is_secret: boolean
          name: string
          rarity: string
          requirement_type: string
          requirement_value: number
          updated_at: string
          xp_reward: number
        }
        ComputedFields: never
        Insert: {
          badge_color?: string | null
          category?: string
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          is_secret?: boolean
          name: string
          rarity?: string
          requirement_type?: string
          requirement_value?: number
          updated_at?: string
          xp_reward?: number
        }
        Update: {
          badge_color?: string | null
          category?: string
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          is_secret?: boolean
          name?: string
          rarity?: string
          requirement_type?: string
          requirement_value?: number
          updated_at?: string
          xp_reward?: number
        }
        Relationships: []
      }
      admin_activity_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json | null
          id: string
          ip_address: string | null
          resource_id: string | null
          resource_type: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          ip_address?: string | null
          resource_id?: string | null
          resource_type: string
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          ip_address?: string | null
          resource_id?: string | null
          resource_type?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      announcements: {
        Row: {
          banner_color: string | null
          content: string
          created_at: string | null
          created_by: string | null
          expires_at: string | null
          icon: string | null
          id: string
          is_active: boolean | null
          priority: number | null
          show_banner: boolean | null
          starts_at: string | null
          target_audience: string | null
          title: string
          type: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          banner_color?: string | null
          content: string
          created_at?: string | null
          created_by?: string | null
          expires_at?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          priority?: number | null
          show_banner?: boolean | null
          starts_at?: string | null
          target_audience?: string | null
          title: string
          type?: string | null
          updated_at?: string | null
        }
        Update: {
          banner_color?: string | null
          content?: string
          created_at?: string | null
          created_by?: string | null
          expires_at?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          priority?: number | null
          show_banner?: boolean | null
          starts_at?: string | null
          target_audience?: string | null
          title?: string
          type?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      banners: {
        Row: {
          background_color: string | null
          click_count: number
          created_at: string
          description: string | null
          expires_at: string | null
          id: string
          image_url: string | null
          is_active: boolean
          link_text: string | null
          link_url: string | null
          position: string
          priority: number
          starts_at: string | null
          target_series_id: string | null
          text_color: string | null
          title: string
          updated_at: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          background_color?: string | null
          click_count?: number
          created_at?: string
          description?: string | null
          expires_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          link_text?: string | null
          link_url?: string | null
          position?: string
          priority?: number
          starts_at?: string | null
          target_series_id?: string | null
          text_color?: string | null
          title: string
          updated_at?: string
          view_count?: number
        }
        Update: {
          background_color?: string | null
          click_count?: number
          created_at?: string
          description?: string | null
          expires_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          link_text?: string | null
          link_url?: string | null
          position?: string
          priority?: number
          starts_at?: string | null
          target_series_id?: string | null
          text_color?: string | null
          title?: string
          updated_at?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "banners_target_series_id_fkey"
            columns: ["target_series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      bookmarks: {
        Row: {
          created_at: string
          id: string
          series_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          series_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          series_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookmarks_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      carousel_items: {
        Row: {
          accent_tagline: string | null
          banner_url: string | null
          created_at: string
          headline_bottom: string | null
          headline_top: string | null
          id: string
          is_active: boolean
          position: number
          series_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accent_tagline?: string | null
          banner_url?: string | null
          created_at?: string
          headline_bottom?: string | null
          headline_top?: string | null
          id?: string
          is_active?: boolean
          position?: number
          series_id: string
          updated_at?: string
        }
        Update: {
          accent_tagline?: string | null
          banner_url?: string | null
          created_at?: string
          headline_bottom?: string | null
          headline_top?: string | null
          id?: string
          is_active?: boolean
          position?: number
          series_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "carousel_items_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: true
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      chapter_pages: {
        Row: {
          chapter_id: string
          height: number | null
          id: string
          image_url: string
          page_number: number
          storage_key: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          height?: number | null
          id?: string
          image_url: string
          page_number: number
          storage_key?: string | null
          width?: number | null
        }
        Update: {
          chapter_id?: string
          height?: number | null
          id?: string
          image_url?: string
          page_number?: number
          storage_key?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "chapter_pages_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      chapter_reactions: {
        Row: {
          chapter_id: string
          created_at: string
          id: string
          reaction_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          created_at?: string
          id?: string
          reaction_type: string
          user_id: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          id?: string
          reaction_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chapter_reactions_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      chapters: {
        Row: {
          chapter_number: number
          chapter_type: Database["public"]["Enums"]["chapter_type"]
          created_at: string
          credits: Json | null
          id: string
          novel_content: string | null
          scanlation_group: string | null
          scheduled_at: string | null
          series_id: string
          slug: string
          source_url: string | null
          status: Database["public"]["Enums"]["chapter_status"]
          title: string | null
          updated_at: string
          uploaded_by: string | null
          view_count: number
          workflow_stage: string | null
        }
        ComputedFields: never
        Insert: {
          chapter_number: number
          chapter_type?: Database["public"]["Enums"]["chapter_type"]
          created_at?: string
          credits?: Json | null
          id?: string
          novel_content?: string | null
          scanlation_group?: string | null
          scheduled_at?: string | null
          series_id: string
          slug: string
          source_url?: string | null
          status?: Database["public"]["Enums"]["chapter_status"]
          title?: string | null
          updated_at?: string
          uploaded_by?: string | null
          view_count?: number
          workflow_stage?: string | null
        }
        Update: {
          chapter_number?: number
          chapter_type?: Database["public"]["Enums"]["chapter_type"]
          created_at?: string
          credits?: Json | null
          id?: string
          novel_content?: string | null
          scanlation_group?: string | null
          scheduled_at?: string | null
          series_id?: string
          slug?: string
          source_url?: string | null
          status?: Database["public"]["Enums"]["chapter_status"]
          title?: string | null
          updated_at?: string
          uploaded_by?: string | null
          view_count?: number
          workflow_stage?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chapters_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_items: {
        Row: {
          added_at: string | null
          collection_id: string
          id: string
          notes: string | null
          series_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string | null
          collection_id: string
          id?: string
          notes?: string | null
          series_id: string
        }
        Update: {
          added_at?: string | null
          collection_id?: string
          id?: string
          notes?: string | null
          series_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_items_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "reading_collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_items_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      comment_reactions: {
        Row: {
          comment_id: string
          created_at: string
          id: string
          reaction_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          id?: string
          reaction_type: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          id?: string
          reaction_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_reactions_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          attachment_alt: string | null
          attachment_type: string | null
          attachment_url: string | null
          chapter_id: string | null
          content: string
          created_at: string
          id: string
          is_hidden: boolean
          is_pinned: boolean
          is_spoiler: boolean
          moment_id: string | null
          parent_id: string | null
          series_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_alt?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          chapter_id?: string | null
          content: string
          created_at?: string
          id?: string
          is_hidden?: boolean
          is_pinned?: boolean
          is_spoiler?: boolean
          moment_id?: string | null
          parent_id?: string | null
          series_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          attachment_alt?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          chapter_id?: string | null
          content?: string
          created_at?: string
          id?: string
          is_hidden?: boolean
          is_pinned?: boolean
          is_spoiler?: boolean
          moment_id?: string | null
          parent_id?: string | null
          series_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_moment_id_fkey"
            columns: ["moment_id"]
            isOneToOne: false
            referencedRelation: "moments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_roles: {
        Row: {
          color: string
          created_at: string
          description: string
          hoist: boolean
          icon: string | null
          id: string
          mentionable: boolean
          name: string
          permissions: NonNullable<Json>
          position: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          description?: string
          hoist?: boolean
          icon?: string | null
          id: string
          mentionable?: boolean
          name: string
          permissions?: NonNullable<Json>
          position?: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          description?: string
          hoist?: boolean
          icon?: string | null
          id?: string
          mentionable?: boolean
          name?: string
          permissions?: NonNullable<Json>
          position?: number
          updated_at?: string
        }
        Relationships: []
      }
      daily_analytics: {
        Row: {
          active_users: number | null
          avg_reading_time_minutes: number | null
          chapters_read: number | null
          created_at: string | null
          date: string
          id: string
          new_chapters: number | null
          new_series: number | null
          new_users: number | null
          total_bookmarks: number | null
          total_chapters: number | null
          total_comments: number | null
          total_ratings: number | null
          total_series: number | null
          total_users: number | null
          total_views: number | null
          unique_readers: number | null
          updated_at: string | null
          vip_users: number | null
        }
        ComputedFields: never
        Insert: {
          active_users?: number | null
          avg_reading_time_minutes?: number | null
          chapters_read?: number | null
          created_at?: string | null
          date: string
          id?: string
          new_chapters?: number | null
          new_series?: number | null
          new_users?: number | null
          total_bookmarks?: number | null
          total_chapters?: number | null
          total_comments?: number | null
          total_ratings?: number | null
          total_series?: number | null
          total_users?: number | null
          total_views?: number | null
          unique_readers?: number | null
          updated_at?: string | null
          vip_users?: number | null
        }
        Update: {
          active_users?: number | null
          avg_reading_time_minutes?: number | null
          chapters_read?: number | null
          created_at?: string | null
          date?: string
          id?: string
          new_chapters?: number | null
          new_series?: number | null
          new_users?: number | null
          total_bookmarks?: number | null
          total_chapters?: number | null
          total_comments?: number | null
          total_ratings?: number | null
          total_series?: number | null
          total_users?: number | null
          total_views?: number | null
          unique_readers?: number | null
          updated_at?: string | null
          vip_users?: number | null
        }
        Relationships: []
      }
      genres: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      moderation_queue: {
        Row: {
          action_taken: string | null
          auto_flagged: boolean
          content_id: string
          content_type: string
          created_at: string
          flag_score: number | null
          id: string
          priority: string
          reason: string
          reported_by: string | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source_report_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_taken?: string | null
          auto_flagged?: boolean
          content_id: string
          content_type: string
          created_at?: string
          flag_score?: number | null
          id?: string
          priority?: string
          reason: string
          reported_by?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_report_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          action_taken?: string | null
          auto_flagged?: boolean
          content_id?: string
          content_type?: string
          created_at?: string
          flag_score?: number | null
          id?: string
          priority?: string
          reason?: string
          reported_by?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_report_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "moderation_queue_source_report_id_fkey"
            columns: ["source_report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      moment_likes: {
        Row: {
          created_at: string
          id: string
          moment_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          moment_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          moment_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moment_likes_moment_id_fkey"
            columns: ["moment_id"]
            isOneToOne: false
            referencedRelation: "moments"
            referencedColumns: ["id"]
          },
        ]
      }
      moments: {
        Row: {
          caption: string | null
          chapter_id: string | null
          created_at: string
          height: number
          id: string
          like_count: number
          media_key: string
          media_url: string
          page_number: number
          page_offset: number
          series_id: string
          updated_at: string
          user_id: string
          visibility: string
          width: number
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          chapter_id?: string | null
          created_at?: string
          height?: number
          id?: string
          like_count?: number
          media_key: string
          media_url: string
          page_number: number
          page_offset?: number
          series_id: string
          updated_at?: string
          user_id: string
          visibility?: string
          width?: number
        }
        Update: {
          caption?: string | null
          chapter_id?: string | null
          created_at?: string
          height?: number
          id?: string
          like_count?: number
          media_key?: string
          media_url?: string
          page_number?: number
          page_offset?: number
          series_id?: string
          updated_at?: string
          user_id?: string
          visibility?: string
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "moments_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moments_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_badges: {
        Row: {
          badge_color: string | null
          created_at: string | null
          description: string | null
          icon: string | null
          id: string
          is_active: boolean | null
          name: string
          requirement_type: string
          requirement_value: number | null
        }
        ComputedFields: never
        Insert: {
          badge_color?: string | null
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          requirement_type: string
          requirement_value?: number | null
        }
        Update: {
          badge_color?: string | null
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          requirement_type?: string
          requirement_value?: number | null
        }
        Relationships: []
      }
      profile_integrations: {
        Row: {
          created_at: string
          id: string
          state: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          state?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          state?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profile_widgets: {
        Row: {
          created_at: string | null
          embed_code: string | null
          id: string
          theme: string | null
          updated_at: string | null
          user_id: string
          view_count: number | null
          widget_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          embed_code?: string | null
          id?: string
          theme?: string | null
          updated_at?: string | null
          user_id: string
          view_count?: number | null
          widget_type: string
        }
        Update: {
          created_at?: string | null
          embed_code?: string | null
          id?: string
          theme?: string | null
          updated_at?: string | null
          user_id?: string
          view_count?: number | null
          widget_type?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          accent_color: string | null
          avatar_frame: string | null
          avatar_framing: Json | null
          avatar_shape: string | null
          avatar_url: string | null
          ban_reason: string | null
          banned_at: string | null
          banner_url: string | null
          bio: string | null
          cover_framing: Json | null
          created_at: string
          custom_status: string | null
          display_name: string | null
          equipped_badge_ids: string[] | null
          experience_points: number | null
          favorite_series_ids: string[] | null
          id: string
          is_banned: boolean
          is_vip: boolean | null
          last_read_date: string | null
          notification_settings: Json | null
          presence: string | null
          profile_visibility: string | null
          pronouns: string | null
          reader_settings: Json | null
          reader_title: string | null
          reading_streak: number | null
          show_achievements: boolean | null
          show_reading_history: boolean | null
          show_statistics: boolean | null
          social_anilist: string | null
          social_discord: string | null
          social_instagram: string | null
          social_mal: string | null
          social_twitter: string | null
          social_website: string | null
          staff_profile: Json | null
          theme_preference: string | null
          user_id: string
          user_level: number | null
          username: string
          username_changed_at: string | null
          vip_expires_at: string | null
          vip_tier: string | null
        }
        ComputedFields: never
        Insert: {
          accent_color?: string | null
          avatar_frame?: string | null
          avatar_framing?: Json | null
          avatar_shape?: string | null
          avatar_url?: string | null
          ban_reason?: string | null
          banned_at?: string | null
          banner_url?: string | null
          bio?: string | null
          cover_framing?: Json | null
          created_at?: string
          custom_status?: string | null
          display_name?: string | null
          equipped_badge_ids?: string[] | null
          experience_points?: number | null
          favorite_series_ids?: string[] | null
          id?: string
          is_banned?: boolean
          is_vip?: boolean | null
          last_read_date?: string | null
          notification_settings?: Json | null
          presence?: string | null
          profile_visibility?: string | null
          pronouns?: string | null
          reader_settings?: Json | null
          reader_title?: string | null
          reading_streak?: number | null
          show_achievements?: boolean | null
          show_reading_history?: boolean | null
          show_statistics?: boolean | null
          social_anilist?: string | null
          social_discord?: string | null
          social_instagram?: string | null
          social_mal?: string | null
          social_twitter?: string | null
          social_website?: string | null
          staff_profile?: Json | null
          theme_preference?: string | null
          user_id: string
          user_level?: number | null
          username: string
          username_changed_at?: string | null
          vip_expires_at?: string | null
          vip_tier?: string | null
        }
        Update: {
          accent_color?: string | null
          avatar_frame?: string | null
          avatar_framing?: Json | null
          avatar_shape?: string | null
          avatar_url?: string | null
          ban_reason?: string | null
          banned_at?: string | null
          banner_url?: string | null
          bio?: string | null
          cover_framing?: Json | null
          created_at?: string
          custom_status?: string | null
          display_name?: string | null
          equipped_badge_ids?: string[] | null
          experience_points?: number | null
          favorite_series_ids?: string[] | null
          id?: string
          is_banned?: boolean
          is_vip?: boolean | null
          last_read_date?: string | null
          notification_settings?: Json | null
          presence?: string | null
          profile_visibility?: string | null
          pronouns?: string | null
          reader_settings?: Json | null
          reader_title?: string | null
          reading_streak?: number | null
          show_achievements?: boolean | null
          show_reading_history?: boolean | null
          show_statistics?: boolean | null
          social_anilist?: string | null
          social_discord?: string | null
          social_instagram?: string | null
          social_mal?: string | null
          social_twitter?: string | null
          social_website?: string | null
          staff_profile?: Json | null
          theme_preference?: string | null
          user_id?: string
          user_level?: number | null
          username?: string
          username_changed_at?: string | null
          vip_expires_at?: string | null
          vip_tier?: string | null
        }
        Relationships: []
      }
      ratings: {
        Row: {
          created_at: string
          id: string
          rating: number
          series_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          rating: number
          series_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          rating?: number
          series_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ratings_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      reading_collections: {
        Row: {
          cover_url: string | null
          created_at: string | null
          description: string | null
          id: string
          is_public: boolean | null
          item_count: number | null
          name: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cover_url?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_public?: boolean | null
          item_count?: number | null
          name: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          cover_url?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_public?: boolean | null
          item_count?: number | null
          name?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      reading_goals: {
        Row: {
          completed_at: string | null
          created_at: string | null
          current_value: number | null
          end_date: string | null
          goal_type: string
          id: string
          is_active: boolean | null
          start_date: string
          target_type: string
          target_value: number
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string | null
          current_value?: number | null
          end_date?: string | null
          goal_type: string
          id?: string
          is_active?: boolean | null
          start_date?: string
          target_type: string
          target_value: number
          updated_at?: string | null
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string | null
          current_value?: number | null
          end_date?: string | null
          goal_type?: string
          id?: string
          is_active?: boolean | null
          start_date?: string
          target_type?: string
          target_value?: number
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      reading_history: {
        Row: {
          chapter_id: string
          id: string
          progress: number
          series_id: string
          updated_at: string
          user_id: string
          xp_awarded: boolean
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          id?: string
          progress?: number
          series_id: string
          updated_at?: string
          user_id: string
          xp_awarded?: boolean
        }
        Update: {
          chapter_id?: string
          id?: string
          progress?: number
          series_id?: string
          updated_at?: string
          user_id?: string
          xp_awarded?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "reading_history_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_history_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      reading_sessions: {
        Row: {
          chapter_id: string
          completed: boolean | null
          created_at: string | null
          device_type: string | null
          duration_seconds: number | null
          ended_at: string | null
          id: string
          pages_read: number | null
          series_id: string
          started_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          completed?: boolean | null
          created_at?: string | null
          device_type?: string | null
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          pages_read?: number | null
          series_id: string
          started_at?: string | null
          user_id?: string | null
        }
        Update: {
          chapter_id?: string
          completed?: boolean | null
          created_at?: string | null
          device_type?: string | null
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          pages_read?: number | null
          series_id?: string
          started_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reading_sessions_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_sessions_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recycle_bin: {
        Row: {
          deleted_at: string
          deleted_by: string | null
          deleted_by_username: string | null
          expires_at: string
          id: string
          item_id: string
          item_type: string
          metadata: NonNullable<Json>
          original_table: string
          title: string
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string
          deleted_by?: string | null
          deleted_by_username?: string | null
          expires_at?: string
          id?: string
          item_id: string
          item_type: string
          metadata?: NonNullable<Json>
          original_table: string
          title: string
        }
        Update: {
          deleted_at?: string
          deleted_by?: string | null
          deleted_by_username?: string | null
          expires_at?: string
          id?: string
          item_id?: string
          item_type?: string
          metadata?: NonNullable<Json>
          original_table?: string
          title?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          created_at: string
          id: string
          reason: string
          status: Database["public"]["Enums"]["report_status"]
          target_id: string
          target_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reason: string
          status?: Database["public"]["Enums"]["report_status"]
          target_id: string
          target_type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string
          status?: Database["public"]["Enums"]["report_status"]
          target_id?: string
          target_type?: string
          user_id?: string
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          can_delete: boolean
          can_manage_roles: boolean
          can_manage_settings: boolean
          can_manage_users: boolean
          can_moderate: boolean
          can_publish: boolean
          can_read: boolean
          can_view_analytics: boolean
          can_write: boolean
          created_at: string
          id: string
          resource_type: string
          role_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          can_delete?: boolean
          can_manage_roles?: boolean
          can_manage_settings?: boolean
          can_manage_users?: boolean
          can_moderate?: boolean
          can_publish?: boolean
          can_read?: boolean
          can_view_analytics?: boolean
          can_write?: boolean
          created_at?: string
          id?: string
          resource_type?: string
          role_name: string
          updated_at?: string
        }
        Update: {
          can_delete?: boolean
          can_manage_roles?: boolean
          can_manage_settings?: boolean
          can_manage_users?: boolean
          can_moderate?: boolean
          can_publish?: boolean
          can_read?: boolean
          can_view_analytics?: boolean
          can_write?: boolean
          created_at?: string
          id?: string
          resource_type?: string
          role_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      series: {
        Row: {
          alternative_titles: string | null
          artist: string | null
          author: string | null
          chapter_count: number | null
          content_rating: Database["public"]["Enums"]["content_rating"]
          cover_url: string | null
          created_at: string
          description: string | null
          estimated_next_release_at: string | null
          id: string
          is_featured: boolean
          is_hidden: boolean
          is_trending: boolean
          rating_average: number
          release_cadence: string | null
          release_year: number | null
          slug: string
          status: Database["public"]["Enums"]["series_status"]
          title: string
          type: Database["public"]["Enums"]["series_type"]
          universe: string | null
          universe_role: string | null
          updated_at: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          alternative_titles?: string | null
          artist?: string | null
          author?: string | null
          chapter_count?: number | null
          content_rating?: Database["public"]["Enums"]["content_rating"]
          cover_url?: string | null
          created_at?: string
          description?: string | null
          estimated_next_release_at?: string | null
          id?: string
          is_featured?: boolean
          is_hidden?: boolean
          is_trending?: boolean
          rating_average?: number
          release_cadence?: string | null
          release_year?: number | null
          slug: string
          status?: Database["public"]["Enums"]["series_status"]
          title: string
          type?: Database["public"]["Enums"]["series_type"]
          universe?: string | null
          universe_role?: string | null
          updated_at?: string
          view_count?: number
        }
        Update: {
          alternative_titles?: string | null
          artist?: string | null
          author?: string | null
          chapter_count?: number | null
          content_rating?: Database["public"]["Enums"]["content_rating"]
          cover_url?: string | null
          created_at?: string
          description?: string | null
          estimated_next_release_at?: string | null
          id?: string
          is_featured?: boolean
          is_hidden?: boolean
          is_trending?: boolean
          rating_average?: number
          release_cadence?: string | null
          release_year?: number | null
          slug?: string
          status?: Database["public"]["Enums"]["series_status"]
          title?: string
          type?: Database["public"]["Enums"]["series_type"]
          universe?: string | null
          universe_role?: string | null
          updated_at?: string
          view_count?: number
        }
        Relationships: []
      }
      series_analytics: {
        Row: {
          avg_rating: number | null
          bookmarks_today: number | null
          chapters_read_today: number | null
          comments_today: number | null
          created_at: string | null
          date: string
          id: string
          series_id: string
          total_bookmarks: number | null
          total_comments: number | null
          total_views: number | null
          unique_readers_today: number | null
          updated_at: string | null
          views_today: number | null
        }
        ComputedFields: never
        Insert: {
          avg_rating?: number | null
          bookmarks_today?: number | null
          chapters_read_today?: number | null
          comments_today?: number | null
          created_at?: string | null
          date: string
          id?: string
          series_id: string
          total_bookmarks?: number | null
          total_comments?: number | null
          total_views?: number | null
          unique_readers_today?: number | null
          updated_at?: string | null
          views_today?: number | null
        }
        Update: {
          avg_rating?: number | null
          bookmarks_today?: number | null
          chapters_read_today?: number | null
          comments_today?: number | null
          created_at?: string | null
          date?: string
          id?: string
          series_id?: string
          total_bookmarks?: number | null
          total_comments?: number | null
          total_views?: number | null
          unique_readers_today?: number | null
          updated_at?: string | null
          views_today?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "series_analytics_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      series_covers: {
        Row: {
          created_at: string | null
          id: string
          image_url: string
          position: number
          series_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          image_url: string
          position?: number
          series_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          image_url?: string
          position?: number
          series_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "series_covers_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      series_follows: {
        Row: {
          created_at: string
          id: string
          series_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          series_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          series_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "series_follows_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      series_genres: {
        Row: {
          genre_id: string
          id: string
          series_id: string
        }
        ComputedFields: never
        Insert: {
          genre_id: string
          id?: string
          series_id: string
        }
        Update: {
          genre_id?: string
          id?: string
          series_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "series_genres_genre_id_fkey"
            columns: ["genre_id"]
            isOneToOne: false
            referencedRelation: "genres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "series_genres_genre_id_fkey"
            columns: ["genre_id"]
            isOneToOne: false
            referencedRelation: "user_favorite_genres"
            referencedColumns: ["genre_id"]
          },
          {
            foreignKeyName: "series_genres_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      series_import_logs: {
        Row: {
          chapters_failed: number
          chapters_found: number
          chapters_imported: number
          chapters_skipped: number
          created_at: string
          details: NonNullable<Json>
          id: string
          message: string
          source_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          chapters_failed?: number
          chapters_found?: number
          chapters_imported?: number
          chapters_skipped?: number
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          message: string
          source_id: string
          status: string
        }
        Update: {
          chapters_failed?: number
          chapters_found?: number
          chapters_imported?: number
          chapters_skipped?: number
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          message?: string
          source_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "series_import_logs_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "series_import_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      series_import_sources: {
        Row: {
          auto_publish: boolean
          check_interval_minutes: number
          created_at: string
          enabled: boolean
          estimated_next_release_at: string | null
          id: string
          image_url_example: string | null
          last_checked_at: string | null
          last_error: string | null
          last_scanned_timing_at: string | null
          last_success_at: string | null
          release_cadence: string | null
          scanlation_group: string | null
          series_id: string
          source_site: string | null
          source_url: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_publish?: boolean
          check_interval_minutes?: number
          created_at?: string
          enabled?: boolean
          estimated_next_release_at?: string | null
          id?: string
          image_url_example?: string | null
          last_checked_at?: string | null
          last_error?: string | null
          last_scanned_timing_at?: string | null
          last_success_at?: string | null
          release_cadence?: string | null
          scanlation_group?: string | null
          series_id: string
          source_site?: string | null
          source_url: string
          updated_at?: string
        }
        Update: {
          auto_publish?: boolean
          check_interval_minutes?: number
          created_at?: string
          enabled?: boolean
          estimated_next_release_at?: string | null
          id?: string
          image_url_example?: string | null
          last_checked_at?: string | null
          last_error?: string | null
          last_scanned_timing_at?: string | null
          last_success_at?: string | null
          release_cadence?: string | null
          scanlation_group?: string | null
          series_id?: string
          source_site?: string | null
          source_url?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "series_import_sources_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      series_requests: {
        Row: {
          contact_email: string | null
          created_at: string
          id: string
          notes: string | null
          requested_by: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source_url: string | null
          staff_notes: string | null
          status: string
          title: string
          type: Database["public"]["Enums"]["series_type"] | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_email?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          requested_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_url?: string | null
          staff_notes?: string | null
          status?: string
          title: string
          type?: Database["public"]["Enums"]["series_type"] | null
          updated_at?: string
        }
        Update: {
          contact_email?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          requested_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_url?: string | null
          staff_notes?: string | null
          status?: string
          title?: string
          type?: Database["public"]["Enums"]["series_type"] | null
          updated_at?: string
        }
        Relationships: []
      }
      series_tags: {
        Row: {
          created_at: string | null
          id: string
          series_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          series_id: string
          tag_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          series_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "series_tags_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "series_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      site_import_items: {
        Row: {
          auto_publish: boolean
          chapter_count: number
          chapter_limit: number
          cover_url: string | null
          created_at: string
          error: string | null
          existing_series_id: string | null
          id: string
          import_mode: string
          imported_chapters: number
          job_id: string
          last_chapter_at: string | null
          metadata: NonNullable<Json>
          selected: boolean
          slug: string
          source_series_id: string | null
          source_url: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_publish?: boolean
          chapter_count?: number
          chapter_limit?: number
          cover_url?: string | null
          created_at?: string
          error?: string | null
          existing_series_id?: string | null
          id?: string
          import_mode?: string
          imported_chapters?: number
          job_id: string
          last_chapter_at?: string | null
          metadata?: NonNullable<Json>
          selected?: boolean
          slug: string
          source_series_id?: string | null
          source_url: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          auto_publish?: boolean
          chapter_count?: number
          chapter_limit?: number
          cover_url?: string | null
          created_at?: string
          error?: string | null
          existing_series_id?: string | null
          id?: string
          import_mode?: string
          imported_chapters?: number
          job_id?: string
          last_chapter_at?: string | null
          metadata?: NonNullable<Json>
          selected?: boolean
          slug?: string
          source_series_id?: string | null
          source_url?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_import_items_existing_series_id_fkey"
            columns: ["existing_series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "site_import_items_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "site_import_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      site_import_jobs: {
        Row: {
          created_at: string
          created_by: string | null
          error: string | null
          failed_items: number
          id: string
          imported_items: number
          selected_items: number
          source_site: string
          source_url: string
          status: string
          total_items: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          error?: string | null
          failed_items?: number
          id?: string
          imported_items?: number
          selected_items?: number
          source_site: string
          source_url: string
          status?: string
          total_items?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          error?: string | null
          failed_items?: number
          id?: string
          imported_items?: number
          selected_items?: number
          source_site?: string
          source_url?: string
          status?: string
          total_items?: number
          updated_at?: string
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          branding: NonNullable<Json>
          custom_accent_hex: string
          custom_highlight_hex: string
          custom_secondary_hex: string
          default_color_theme: string
          features: NonNullable<Json>
          footer_variant: string
          id: string
          navbar_variant: string
          payment_config: Json
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          branding?: NonNullable<Json>
          custom_accent_hex?: string
          custom_highlight_hex?: string
          custom_secondary_hex?: string
          default_color_theme?: string
          features?: NonNullable<Json>
          footer_variant?: string
          id?: string
          navbar_variant?: string
          payment_config?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          branding?: NonNullable<Json>
          custom_accent_hex?: string
          custom_highlight_hex?: string
          custom_secondary_hex?: string
          default_color_theme?: string
          features?: NonNullable<Json>
          footer_variant?: string
          id?: string
          navbar_variant?: string
          payment_config?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      tags: {
        Row: {
          color: string | null
          created_at: string | null
          description: string | null
          icon: string | null
          id: string
          name: string
          slug: string
          updated_at: string | null
          usage_count: number | null
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          name: string
          slug: string
          updated_at?: string | null
          usage_count?: number | null
        }
        Update: {
          color?: string | null
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          name?: string
          slug?: string
          updated_at?: string | null
          usage_count?: number | null
        }
        Relationships: []
      }
      user_achievements: {
        Row: {
          achievement_data: Json | null
          achievement_id: string | null
          achievement_type: string
          id: string
          unlocked_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          achievement_data?: Json | null
          achievement_id?: string | null
          achievement_type: string
          id?: string
          unlocked_at?: string | null
          user_id?: string | null
        }
        Update: {
          achievement_data?: Json | null
          achievement_id?: string | null
          achievement_type?: string
          id?: string
          unlocked_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_achievements_achievement_id_fkey"
            columns: ["achievement_id"]
            isOneToOne: false
            referencedRelation: "achievements"
            referencedColumns: ["id"]
          },
        ]
      }
      user_announcements: {
        Row: {
          announcement_id: string
          id: string
          read_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          id?: string
          read_at?: string | null
          user_id: string
        }
        Update: {
          announcement_id?: string
          id?: string
          read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_announcements_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_announcements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          badge_id: string
          earned_at: string | null
          id: string
          is_equipped: boolean | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge_id: string
          earned_at?: string | null
          id?: string
          is_equipped?: boolean | null
          user_id: string
        }
        Update: {
          badge_id?: string
          earned_at?: string | null
          id?: string
          is_equipped?: boolean | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_badge_id_fkey"
            columns: ["badge_id"]
            isOneToOne: false
            referencedRelation: "profile_badges"
            referencedColumns: ["id"]
          },
        ]
      }
      vip_plans: {
        Row: {
          badge_color: string
          checkout_url_monthly: string | null
          checkout_url_yearly: string | null
          currency: string
          discount_label: string
          id: string
          is_active: boolean
          is_popular: boolean
          name: string
          original_monthly_cents: number
          original_yearly_cents: number
          perks: Json
          position: number
          price_monthly_cents: number
          price_yearly_cents: number
          stripe_price_id_monthly: string | null
          stripe_price_id_yearly: string | null
          tagline: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          badge_color?: string
          checkout_url_monthly?: string | null
          checkout_url_yearly?: string | null
          currency?: string
          discount_label?: string
          id: string
          is_active?: boolean
          is_popular?: boolean
          name: string
          original_monthly_cents?: number
          original_yearly_cents?: number
          perks?: Json
          position?: number
          price_monthly_cents?: number
          price_yearly_cents?: number
          stripe_price_id_monthly?: string | null
          stripe_price_id_yearly?: string | null
          tagline?: string
          updated_at?: string
        }
        Update: {
          badge_color?: string
          checkout_url_monthly?: string | null
          checkout_url_yearly?: string | null
          currency?: string
          discount_label?: string
          id?: string
          is_active?: boolean
          is_popular?: boolean
          name?: string
          original_monthly_cents?: number
          original_yearly_cents?: number
          perks?: Json
          position?: number
          price_monthly_cents?: number
          price_yearly_cents?: number
          stripe_price_id_monthly?: string | null
          stripe_price_id_yearly?: string | null
          tagline?: string
          updated_at?: string
        }
        Relationships: []
      }
      vip_subscriptions: {
        Row: {
          amount_cents: number
          billing_cycle: string
          created_at: string
          expires_at: string | null
          id: string
          gateway_order_id: string | null
          notes: string | null
          payment_provider: string
          payment_reference: string | null
          plan_id: string
          starts_at: string | null
          status: string
          stripe_customer_id: string | null
          stripe_session_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number
          billing_cycle?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          gateway_order_id?: string | null
          notes?: string | null
          payment_provider?: string
          payment_reference?: string | null
          plan_id: string
          starts_at?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_session_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          billing_cycle?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          gateway_order_id?: string | null
          notes?: string | null
          payment_provider?: string
          payment_reference?: string | null
          plan_id?: string
          starts_at?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_session_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vip_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "vip_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      user_custom_roles: {
        Row: {
          assigned_by: string | null
          created_at: string
          role_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          role_id: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          role_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_custom_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "custom_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_library: {
        Row: {
          created_at: string
          id: string
          reading_status: Database["public"]["Enums"]["reading_status"]
          series_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reading_status?: Database["public"]["Enums"]["reading_status"]
          series_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          reading_status?: Database["public"]["Enums"]["reading_status"]
          series_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_library_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      user_milestones: {
        Row: {
          achieved_at: string | null
          description: string | null
          icon: string | null
          id: string
          is_celebrated: boolean | null
          milestone_type: string
          milestone_value: number
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_celebrated?: boolean | null
          milestone_type: string
          milestone_value: number
          title: string
          user_id: string
        }
        Update: {
          achieved_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_celebrated?: boolean | null
          milestone_type?: string
          milestone_value?: number
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      user_notifications: {
        Row: {
          created_at: string | null
          icon: string | null
          id: string
          is_read: boolean | null
          link_url: string | null
          message: string | null
          notification_type: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          icon?: string | null
          id?: string
          is_read?: boolean | null
          link_url?: string | null
          message?: string | null
          notification_type: string
          title: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          icon?: string | null
          id?: string
          is_read?: boolean | null
          link_url?: string | null
          message?: string | null
          notification_type?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      user_recommendations: {
        Row: {
          created_at: string | null
          id: string
          reason: string | null
          score: number
          series_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          reason?: string | null
          score?: number
          series_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          reason?: string | null
          score?: number
          series_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_recommendations_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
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
          role?: Database["public"]["Enums"]["app_role"]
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
      xp_events: {
        Row: {
          applies_to: string
          created_at: string
          description: string | null
          ends_at: string | null
          id: string
          is_active: boolean
          name: string
          starts_at: string
          updated_at: string
          xp_multiplier: number
        }
        ComputedFields: never
        Insert: {
          applies_to?: string
          created_at?: string
          description?: string | null
          ends_at?: string | null
          id?: string
          is_active?: boolean
          name: string
          starts_at?: string
          updated_at?: string
          xp_multiplier?: number
        }
        Update: {
          applies_to?: string
          created_at?: string
          description?: string | null
          ends_at?: string | null
          id?: string
          is_active?: boolean
          name?: string
          starts_at?: string
          updated_at?: string
          xp_multiplier?: number
        }
        Relationships: []
      }
      xp_transactions: {
        Row: {
          amount: number
          created_at: string
          description: string | null
          id: string
          reference_id: string | null
          reference_type: string | null
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          description?: string | null
          id?: string
          reference_id?: string | null
          reference_type?: string | null
          source: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string | null
          id?: string
          reference_id?: string | null
          reference_type?: string | null
          source?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      user_favorite_genres: {
        Row: {
          chapter_count: number | null
          genre_id: string | null
          genre_name: string | null
          genre_slug: string | null
          percentage: number | null
          series_count: number | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      _grant_xp: {
        Args: {
          _amount: number
          _description?: string
          _reference_id?: string
          _reference_type?: string
          _source: string
          _user_id: string
        }
        Returns: number
      }
      admin_unlock_chapter: { Args: { _chapter_id: string }; Returns: boolean }
      award_chapter_completion_xp: {
        Args: { _chapter_id: string }
        Returns: {
          description: string
          leveled_up: boolean
          new_level: number
          source: string
          total_xp: number
          xp_gained: number
        }[]
      }
      calculate_daily_analytics: {
        Args: { target_date?: string }
        Returns: undefined
      }
      cleanup_old_data: { Args: Record<PropertyKey, never>; Returns: Json }
      cleanup_stale_guests: {
        Args: { p_older_than_days?: number }
        Returns: {
          deleted_count: number
        }[]
      }
      empty_recycle_bin: { Args: Record<PropertyKey, never>; Returns: number }
      generate_user_recommendations: {
        Args: { target_user_id: string }
        Returns: undefined
      }
      get_chapter_reader_counts: {
        Args: { _series_id: string }
        Returns: {
          chapter_id: string
          reader_count: number
        }[]
      }
      get_most_followed_series: {
        Args: { limit_count?: number }
        Returns: {
          cover_url: string
          follower_count: number
          id: string
          rating_average: number
          slug: string
          status: string
          title: string
          type: string
          view_count: number
        }[]
      }
      get_my_profile_statistics: {
        Args: Record<PropertyKey, never>
        Returns: {
          average_rating: number
          books_read: number
          chapters_logged: number
          chapters_read: number
          comments_posted: number
          days_active: number
          library_completed: number
          library_dropped: number
          library_plan_to_read: number
          library_reading: number
          library_total: number
          moments_captured: number
          ratings_given: number
          replies_received: number
          series_read: number
        }[]
      }
      get_public_library_items: {
        Args: { _limit?: number; _profile_user_id: string }
        Returns: {
          library_id: string
          rating_average: number
          reading_status: Database["public"]["Enums"]["reading_status"]
          series_cover_url: string
          series_id: string
          series_slug: string
          series_status: Database["public"]["Enums"]["series_status"]
          series_title: string
          series_type: Database["public"]["Enums"]["series_type"]
          updated_at: string
          view_count: number
        }[]
      }
      get_public_profile_stats: {
        Args: { _profile_user_id: string }
        Returns: {
          achievements_unlocked: number
          chapters_read: number
          series_followed: number
          show_achievements: boolean
          show_reading_history: boolean
          show_statistics: boolean
        }[]
      }
      get_public_reading_history: {
        Args: { _limit?: number; _profile_user_id: string }
        Returns: {
          chapter_id: string
          chapter_number: number
          chapter_slug: string
          chapter_title: string
          history_id: string
          progress: number
          series_cover_url: string
          series_id: string
          series_slug: string
          series_title: string
          updated_at: string
        }[]
      }
      get_series_moments_stats: {
        Args: { _series_id: string }
        Returns: {
          chapter_count: number
          moment_count: number
          reader_count: number
        }[]
      }
      get_series_top_cultivators: {
        Args: { _limit?: number; _series_id: string }
        Returns: {
          accent_color: string
          avatar_frame: string
          avatar_url: string
          chapters_read: number
          series_qi_collected: number
          total_user_qi: number
          user_id: string
          user_level: number
          username: string
        }[]
      }
      get_series_with_latest_chapters: {
        Args: { limit_count: number; offset_count?: number }
        Returns: {
          cover_url: string
          id: string
          latest_chapter_created_at: string
          recent_chapters: Json
          slug: string
          title: string
          type: string
        }[]
      }
      get_trending_tags: {
        Args: { limit_count?: number }
        Returns: {
          tag_color: string
          tag_id: string
          tag_name: string
          tag_slug: string
          usage_count: number
        }[]
      }
      get_user_reading_history_chapters: {
        Args: { _cutoff?: string; _limit?: number; _user_id: string }
        Returns: {
          chapter_id: string
          chapter_number: number
          chapter_slug: string
          chapter_title: string
          id: string
          progress: number
          series_cover_url: string
          series_id: string
          series_slug: string
          series_title: string
          updated_at: string
        }[]
      }
      get_user_reading_history_series: {
        Args: { _cutoff?: string; _user_id: string }
        Returns: {
          chapter_id: string
          chapter_number: number
          chapter_slug: string
          chapter_title: string
          id: string
          progress: number
          series_cover_url: string
          series_id: string
          series_slug: string
          series_title: string
          updated_at: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_banner_click: {
        Args: { banner_id: string }
        Returns: undefined
      }
      increment_banner_view: { Args: { banner_id: string }; Returns: undefined }
      increment_chapter_view: {
        Args: { _chapter_id: string }
        Returns: undefined
      }
      increment_series_view: {
        Args: { _series_id: string }
        Returns: undefined
      }
      restore_recycle_bin_item: { Args: { bin_id: string }; Returns: Json }
    }
    Enums: {
      app_role: "user" | "moderator" | "admin" | "uploader"
      chapter_status: "draft" | "published" | "scheduled"
      chapter_type: "image" | "novel"
      content_rating: "safe" | "suggestive" | "nsfw" | "pornographic"
      reading_status: "reading" | "completed" | "plan_to_read" | "on_hold" | "dropped"
      report_status: "open" | "reviewing" | "resolved" | "dismissed"
      series_status: "ongoing" | "completed" | "hiatus" | "cancelled"
      series_type: "manga" | "manhwa" | "manhua" | "novel"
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
      app_role: ["user", "moderator", "admin", "uploader"],
      chapter_status: ["draft", "published", "scheduled"],
      chapter_type: ["image", "novel"],
      content_rating: ["safe", "suggestive", "nsfw", "pornographic"],
      reading_status: ["reading", "completed", "plan_to_read", "on_hold", "dropped"],
      report_status: ["open", "reviewing", "resolved", "dismissed"],
      series_status: ["ongoing", "completed", "hiatus", "cancelled"],
      series_type: ["manga", "manhwa", "manhua", "novel"],
    },
  },
} as const
