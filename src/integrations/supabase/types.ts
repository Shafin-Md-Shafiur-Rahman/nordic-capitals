export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      achievements: {
        Row: {
          achieved_on: string;
          competition: string;
          created_at: string;
          id: string;
          is_best: boolean;
          notes: string | null;
          season: string | null;
          sort_order: number;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          achieved_on: string;
          competition: string;
          created_at?: string;
          id?: string;
          is_best?: boolean;
          notes?: string | null;
          season?: string | null;
          sort_order?: number;
          title: string;
          updated_at?: string;
        };
        Update: {
          achieved_on?: string;
          competition?: string;
          created_at?: string;
          id?: string;
          is_best?: boolean;
          notes?: string | null;
          season?: string | null;
          sort_order?: number;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      admin_role_modules: {
        Row: {
          module: string;
          role_id: string;
        };
        ComputedFields: never;
        Insert: {
          module: string;
          role_id: string;
        };
        Update: {
          module?: string;
          role_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "admin_role_modules_role_id_fkey";
            columns: ["role_id"];
            isOneToOne: false;
            referencedRelation: "admin_roles";
            referencedColumns: ["id"];
          },
        ];
      };
      admin_roles: {
        Row: {
          created_at: string;
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      balance_carryovers: {
        Row: {
          amount: number;
          created_at: string;
          from_year: number;
          id: string;
          player_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string;
          from_year: number;
          id?: string;
          player_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          from_year?: number;
          id?: string;
          player_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "balance_carryovers_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "balance_carryovers_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      bank_balance: {
        Row: {
          account_name: string;
          amount: number;
          currency: string;
          fetched_at: string;
          iban: string | null;
          id: number;
        };
        ComputedFields: never;
        Insert: {
          account_name: string;
          amount: number;
          currency?: string;
          fetched_at?: string;
          iban?: string | null;
          id?: number;
        };
        Update: {
          account_name?: string;
          amount?: number;
          currency?: string;
          fetched_at?: string;
          iban?: string | null;
          id?: number;
        };
        Relationships: [];
      };
      bank_transactions: {
        Row: {
          amount: number;
          booked_on: string;
          counterparty: string | null;
          currency: string;
          description: string | null;
          id: string;
          imported_at: string;
          reference: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          booked_on: string;
          counterparty?: string | null;
          currency?: string;
          description?: string | null;
          id: string;
          imported_at?: string;
          reference?: string | null;
        };
        Update: {
          amount?: number;
          booked_on?: string;
          counterparty?: string | null;
          currency?: string;
          description?: string | null;
          id?: string;
          imported_at?: string;
          reference?: string | null;
        };
        Relationships: [];
      };
      birthday_reminders: {
        Row: {
          attempts: number;
          birthday: string;
          created_at: string;
          error: string | null;
          id: string;
          player_id: string;
          recipient_email: string;
          recipient_name: string | null;
          sent_at: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          birthday: string;
          created_at?: string;
          error?: string | null;
          id?: string;
          player_id: string;
          recipient_email: string;
          recipient_name?: string | null;
          sent_at?: string | null;
          status?: string;
        };
        Update: {
          attempts?: number;
          birthday?: string;
          created_at?: string;
          error?: string | null;
          id?: string;
          player_id?: string;
          recipient_email?: string;
          recipient_name?: string | null;
          sent_at?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "birthday_reminders_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "birthday_reminders_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      birthday_settings: {
        Row: {
          auto_send: boolean;
          id: number;
          remind_management: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          auto_send?: boolean;
          id?: number;
          remind_management?: boolean;
          updated_at?: string;
        };
        Update: {
          auto_send?: boolean;
          id?: number;
          remind_management?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      birthday_wishes: {
        Row: {
          attempts: number;
          automatic: boolean;
          created_at: string;
          error: string | null;
          id: string;
          player_id: string;
          sent_at: string | null;
          status: string;
          year: number;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          automatic?: boolean;
          created_at?: string;
          error?: string | null;
          id?: string;
          player_id: string;
          sent_at?: string | null;
          status: string;
          year: number;
        };
        Update: {
          attempts?: number;
          automatic?: boolean;
          created_at?: string;
          error?: string | null;
          id?: string;
          player_id?: string;
          sent_at?: string | null;
          status?: string;
          year?: number;
        };
        Relationships: [
          {
            foreignKeyName: "birthday_wishes_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "birthday_wishes_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      club_contacts: {
        Row: {
          club_facebook: string | null;
          club_id: string | null;
          club_name: string | null;
          club_website: string | null;
          created_at: string;
          email: string | null;
          facebook_id: string | null;
          id: string;
          notes: string | null;
          person_name: string | null;
          phone: string | null;
          role: string | null;
          updated_at: string;
          whatsapp: string | null;
          whatsapp_same_as_phone: boolean;
        };
        ComputedFields: never;
        Insert: {
          club_facebook?: string | null;
          club_id?: string | null;
          club_name?: string | null;
          club_website?: string | null;
          created_at?: string;
          email?: string | null;
          facebook_id?: string | null;
          id?: string;
          notes?: string | null;
          person_name?: string | null;
          phone?: string | null;
          role?: string | null;
          updated_at?: string;
          whatsapp?: string | null;
          whatsapp_same_as_phone?: boolean;
        };
        Update: {
          club_facebook?: string | null;
          club_id?: string | null;
          club_name?: string | null;
          club_website?: string | null;
          created_at?: string;
          email?: string | null;
          facebook_id?: string | null;
          id?: string;
          notes?: string | null;
          person_name?: string | null;
          phone?: string | null;
          role?: string | null;
          updated_at?: string;
          whatsapp?: string | null;
          whatsapp_same_as_phone?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "club_contacts_club_id_fkey";
            columns: ["club_id"];
            isOneToOne: false;
            referencedRelation: "clubs";
            referencedColumns: ["id"];
          },
        ];
      };
      club_profile: {
        Row: {
          active_season: number;
          banner_path: string | null;
          business_id: string | null;
          club_name: string;
          email: string | null;
          facebook_url: string | null;
          favicon_path: string | null;
          founded_on: string | null;
          id: number;
          instagram_url: string | null;
          logo_path: string | null;
          phone: string | null;
          speech_preview_chars: number;
          updated_at: string;
          website_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          active_season?: number;
          banner_path?: string | null;
          business_id?: string | null;
          club_name?: string;
          email?: string | null;
          facebook_url?: string | null;
          favicon_path?: string | null;
          founded_on?: string | null;
          id?: number;
          instagram_url?: string | null;
          logo_path?: string | null;
          phone?: string | null;
          speech_preview_chars?: number;
          updated_at?: string;
          website_url?: string | null;
        };
        Update: {
          active_season?: number;
          banner_path?: string | null;
          business_id?: string | null;
          club_name?: string;
          email?: string | null;
          facebook_url?: string | null;
          favicon_path?: string | null;
          founded_on?: string | null;
          id?: number;
          instagram_url?: string | null;
          logo_path?: string | null;
          phone?: string | null;
          speech_preview_chars?: number;
          updated_at?: string;
          website_url?: string | null;
        };
        Relationships: [];
      };
      club_settings: {
        Row: {
          account_name: string | null;
          bic: string | null;
          email_notifications_enabled: boolean;
          iban: string | null;
          id: number;
          reminder_day: number;
          updated_at: string;
          whatsapp_notifications_enabled: boolean;
        };
        ComputedFields: never;
        Insert: {
          account_name?: string | null;
          bic?: string | null;
          email_notifications_enabled?: boolean;
          iban?: string | null;
          id?: number;
          reminder_day?: number;
          updated_at?: string;
          whatsapp_notifications_enabled?: boolean;
        };
        Update: {
          account_name?: string | null;
          bic?: string | null;
          email_notifications_enabled?: boolean;
          iban?: string | null;
          id?: number;
          reminder_day?: number;
          updated_at?: string;
          whatsapp_notifications_enabled?: boolean;
        };
        Relationships: [];
      };
      clubs: {
        Row: {
          created_at: string;
          facebook_url: string | null;
          id: string;
          name: string;
          notes: string | null;
          updated_at: string;
          website_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          facebook_url?: string | null;
          id?: string;
          name: string;
          notes?: string | null;
          updated_at?: string;
          website_url?: string | null;
        };
        Update: {
          created_at?: string;
          facebook_url?: string | null;
          id?: string;
          name?: string;
          notes?: string | null;
          updated_at?: string;
          website_url?: string | null;
        };
        Relationships: [];
      };
      communication_messages: {
        Row: {
          audience: string;
          body: string;
          created_at: string;
          failed: NonNullable<Json>;
          format: string;
          id: string;
          recipient_count: number;
          sent: number;
          sent_by: string | null;
          sent_by_email: string | null;
          subject: string;
        };
        ComputedFields: never;
        Insert: {
          audience: string;
          body: string;
          created_at?: string;
          failed?: NonNullable<Json>;
          format: string;
          id?: string;
          recipient_count?: number;
          sent?: number;
          sent_by?: string | null;
          sent_by_email?: string | null;
          subject: string;
        };
        Update: {
          audience?: string;
          body?: string;
          created_at?: string;
          failed?: NonNullable<Json>;
          format?: string;
          id?: string;
          recipient_count?: number;
          sent?: number;
          sent_by?: string | null;
          sent_by_email?: string | null;
          subject?: string;
        };
        Relationships: [];
      };
      contact_messages: {
        Row: {
          created_at: string;
          email: string;
          id: string;
          message: string;
          name: string;
          phone: string | null;
          read_at: string | null;
          subject: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          id?: string;
          message: string;
          name: string;
          phone?: string | null;
          read_at?: string | null;
          subject?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string;
          id?: string;
          message?: string;
          name?: string;
          phone?: string | null;
          read_at?: string | null;
          subject?: string | null;
        };
        Relationships: [];
      };
      contact_replies: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          message_id: string;
          sent_by: string | null;
          sent_by_email: string | null;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          id?: string;
          message_id: string;
          sent_by?: string | null;
          sent_by_email?: string | null;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          message_id?: string;
          sent_by?: string | null;
          sent_by_email?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "contact_replies_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "contact_messages";
            referencedColumns: ["id"];
          },
        ];
      };
      cricket_matches: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          match_date: string | null;
          opp_balls: number | null;
          opp_runs: number | null;
          opp_wickets: number | null;
          opponent: string;
          our_balls: number | null;
          our_runs: number | null;
          our_wickets: number | null;
          result: string;
          result_text: string | null;
          source_reference: string | null;
          tournament: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          match_date?: string | null;
          opp_balls?: number | null;
          opp_runs?: number | null;
          opp_wickets?: number | null;
          opponent: string;
          our_balls?: number | null;
          our_runs?: number | null;
          our_wickets?: number | null;
          result?: string;
          result_text?: string | null;
          source_reference?: string | null;
          tournament: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          match_date?: string | null;
          opp_balls?: number | null;
          opp_runs?: number | null;
          opp_wickets?: number | null;
          opponent?: string;
          our_balls?: number | null;
          our_runs?: number | null;
          our_wickets?: number | null;
          result?: string;
          result_text?: string | null;
          source_reference?: string | null;
          tournament?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cricket_matches_tournament_fkey";
            columns: ["tournament"];
            isOneToOne: false;
            referencedRelation: "cricket_tournaments";
            referencedColumns: ["name"];
          },
        ];
      };
      cricket_name_links: {
        Row: {
          is_guest: boolean;
          player_id: string | null;
          source_name: string;
          source_player_id: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          is_guest?: boolean;
          player_id?: string | null;
          source_name: string;
          source_player_id: number;
          updated_at?: string;
        };
        Update: {
          is_guest?: boolean;
          player_id?: string | null;
          source_name?: string;
          source_player_id?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cricket_name_links_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "cricket_name_links_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      cricket_player_stats: {
        Row: {
          balls_bowled: number;
          balls_faced: number;
          batted: boolean;
          bowled: boolean;
          catches: number;
          caught_behind: number;
          fours: number;
          id: string;
          is_captain: boolean;
          is_keeper: boolean;
          maidens: number;
          match_id: string;
          name: string;
          not_out: boolean;
          player_id: string | null;
          run_outs: number;
          runs: number;
          runs_conceded: number;
          sixes: number;
          source_player_id: number | null;
          stumpings: number;
          wickets: number;
        };
        ComputedFields: never;
        Insert: {
          balls_bowled?: number;
          balls_faced?: number;
          batted?: boolean;
          bowled?: boolean;
          catches?: number;
          caught_behind?: number;
          fours?: number;
          id?: string;
          is_captain?: boolean;
          is_keeper?: boolean;
          maidens?: number;
          match_id: string;
          name: string;
          not_out?: boolean;
          player_id?: string | null;
          run_outs?: number;
          runs?: number;
          runs_conceded?: number;
          sixes?: number;
          source_player_id?: number | null;
          stumpings?: number;
          wickets?: number;
        };
        Update: {
          balls_bowled?: number;
          balls_faced?: number;
          batted?: boolean;
          bowled?: boolean;
          catches?: number;
          caught_behind?: number;
          fours?: number;
          id?: string;
          is_captain?: boolean;
          is_keeper?: boolean;
          maidens?: number;
          match_id?: string;
          name?: string;
          not_out?: boolean;
          player_id?: string | null;
          run_outs?: number;
          runs?: number;
          runs_conceded?: number;
          sixes?: number;
          source_player_id?: number | null;
          stumpings?: number;
          wickets?: number;
        };
        Relationships: [
          {
            foreignKeyName: "cricket_player_stats_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "cricket_matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cricket_player_stats_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "cricket_player_stats_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      cricket_tournaments: {
        Row: {
          created_at: string;
          end_date: string | null;
          link: string | null;
          name: string;
          start_date: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          end_date?: string | null;
          link?: string | null;
          name: string;
          start_date?: string | null;
        };
        Update: {
          created_at?: string;
          end_date?: string | null;
          link?: string | null;
          name?: string;
          start_date?: string | null;
        };
        Relationships: [];
      };
      email_settings: {
        Row: {
          from_email: string | null;
          from_name: string | null;
          gmail_password_set: boolean;
          gmail_user: string | null;
          id: number;
          provider: Database["public"]["Enums"]["email_provider"] | null;
          reply_to: string | null;
          resend_api_key_set: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          from_email?: string | null;
          from_name?: string | null;
          gmail_password_set?: boolean;
          gmail_user?: string | null;
          id?: number;
          provider?: Database["public"]["Enums"]["email_provider"] | null;
          reply_to?: string | null;
          resend_api_key_set?: boolean;
          updated_at?: string;
        };
        Update: {
          from_email?: string | null;
          from_name?: string | null;
          gmail_password_set?: boolean;
          gmail_user?: string | null;
          id?: number;
          provider?: Database["public"]["Enums"]["email_provider"] | null;
          reply_to?: string | null;
          resend_api_key_set?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      events: {
        Row: {
          created_at: string;
          ends_on: string | null;
          id: string;
          is_public: boolean;
          kind: Database["public"]["Enums"]["event_kind"];
          location: string | null;
          map_url: string | null;
          name: string;
          notes: string | null;
          start_time: string | null;
          starts_on: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_on?: string | null;
          id?: string;
          is_public?: boolean;
          kind?: Database["public"]["Enums"]["event_kind"];
          location?: string | null;
          map_url?: string | null;
          name: string;
          notes?: string | null;
          start_time?: string | null;
          starts_on: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          ends_on?: string | null;
          id?: string;
          is_public?: boolean;
          kind?: Database["public"]["Enums"]["event_kind"];
          location?: string | null;
          map_url?: string | null;
          name?: string;
          notes?: string | null;
          start_time?: string | null;
          starts_on?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      expense_categories: {
        Row: {
          created_at: string;
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      expense_claims: {
        Row: {
          admin_note: string | null;
          amount: number;
          category_id: string;
          created_at: string;
          expense_id: string | null;
          id: string;
          paid_on: string | null;
          payment_receipt_path: string | null;
          player_id: string;
          receipt_path: string;
          spent_on: string;
          status: Database["public"]["Enums"]["expense_claim_status"];
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          admin_note?: string | null;
          amount: number;
          category_id: string;
          created_at?: string;
          expense_id?: string | null;
          id?: string;
          paid_on?: string | null;
          payment_receipt_path?: string | null;
          player_id: string;
          receipt_path: string;
          spent_on: string;
          status?: Database["public"]["Enums"]["expense_claim_status"];
          title: string;
          updated_at?: string;
        };
        Update: {
          admin_note?: string | null;
          amount?: number;
          category_id?: string;
          created_at?: string;
          expense_id?: string | null;
          id?: string;
          paid_on?: string | null;
          payment_receipt_path?: string | null;
          player_id?: string;
          receipt_path?: string;
          spent_on?: string;
          status?: Database["public"]["Enums"]["expense_claim_status"];
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "expense_claims_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "expense_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expense_claims_expense_id_fkey";
            columns: ["expense_id"];
            isOneToOne: true;
            referencedRelation: "expenses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expense_claims_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "expense_claims_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      expenses: {
        Row: {
          amount: number;
          category_id: string;
          created_at: string;
          description: string | null;
          id: string;
          spent_on: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          category_id: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          spent_on?: string;
        };
        Update: {
          amount?: number;
          category_id?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          spent_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: "expenses_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "expense_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      form_submissions: {
        Row: {
          answers: NonNullable<Json>;
          created_at: string;
          form_id: string;
          id: string;
          reviewed: boolean;
        };
        ComputedFields: never;
        Insert: {
          answers: NonNullable<Json>;
          created_at?: string;
          form_id: string;
          id?: string;
          reviewed?: boolean;
        };
        Update: {
          answers?: NonNullable<Json>;
          created_at?: string;
          form_id?: string;
          id?: string;
          reviewed?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "form_submissions_form_id_fkey";
            columns: ["form_id"];
            isOneToOne: false;
            referencedRelation: "forms";
            referencedColumns: ["id"];
          },
        ];
      };
      forms: {
        Row: {
          banner_path: string | null;
          created_at: string;
          fields: NonNullable<Json>;
          id: string;
          intro: string | null;
          is_open: boolean;
          slug: string;
          subtitle: string | null;
          success_message: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          banner_path?: string | null;
          created_at?: string;
          fields?: NonNullable<Json>;
          id?: string;
          intro?: string | null;
          is_open?: boolean;
          slug: string;
          subtitle?: string | null;
          success_message?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          banner_path?: string | null;
          created_at?: string;
          fields?: NonNullable<Json>;
          id?: string;
          intro?: string | null;
          is_open?: boolean;
          slug?: string;
          subtitle?: string | null;
          success_message?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      home_pictures: {
        Row: {
          alt: string | null;
          created_at: string;
          id: string;
          image_path: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          alt?: string | null;
          created_at?: string;
          id?: string;
          image_path: string;
          sort_order?: number;
        };
        Update: {
          alt?: string | null;
          created_at?: string;
          id?: string;
          image_path?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      income_categories: {
        Row: {
          created_at: string;
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      incomes: {
        Row: {
          amount: number;
          category_id: string;
          created_at: string;
          description: string | null;
          id: string;
          received_on: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          category_id: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          received_on?: string;
        };
        Update: {
          amount?: number;
          category_id?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          received_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: "incomes_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "income_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      instalment_plans: {
        Row: {
          category_id: string;
          created_at: string;
          description: string;
          due_day: number;
          id: string;
          instalment_count: number;
          start_month: string;
          total_amount: number;
        };
        ComputedFields: never;
        Insert: {
          category_id: string;
          created_at?: string;
          description: string;
          due_day: number;
          id?: string;
          instalment_count: number;
          start_month: string;
          total_amount: number;
        };
        Update: {
          category_id?: string;
          created_at?: string;
          description?: string;
          due_day?: number;
          id?: string;
          instalment_count?: number;
          start_month?: string;
          total_amount?: number;
        };
        Relationships: [
          {
            foreignKeyName: "instalment_plans_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "expense_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      instalments: {
        Row: {
          amount: number;
          due_date: string;
          id: string;
          instalment_number: number;
          paid_on: string | null;
          plan_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          due_date: string;
          id?: string;
          instalment_number: number;
          paid_on?: string | null;
          plan_id: string;
        };
        Update: {
          amount?: number;
          due_date?: string;
          id?: string;
          instalment_number?: number;
          paid_on?: string | null;
          plan_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "instalments_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "instalment_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      logistics_categories: {
        Row: {
          created_at: string;
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      logistics_items: {
        Row: {
          category_id: string;
          created_at: string;
          id: string;
          lendable: boolean;
          name: string;
          notes: string | null;
          quantity: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category_id: string;
          created_at?: string;
          id?: string;
          lendable?: boolean;
          name: string;
          notes?: string | null;
          quantity?: number;
          updated_at?: string;
        };
        Update: {
          category_id?: string;
          created_at?: string;
          id?: string;
          lendable?: boolean;
          name?: string;
          notes?: string | null;
          quantity?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "logistics_items_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "logistics_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      logistics_loans: {
        Row: {
          created_at: string;
          due_on: string | null;
          given_on: string;
          id: string;
          item_id: string;
          notes: string | null;
          player_id: string;
          quantity: number;
          returned_on: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          due_on?: string | null;
          given_on: string;
          id?: string;
          item_id: string;
          notes?: string | null;
          player_id: string;
          quantity?: number;
          returned_on?: string | null;
        };
        Update: {
          created_at?: string;
          due_on?: string | null;
          given_on?: string;
          id?: string;
          item_id?: string;
          notes?: string | null;
          player_id?: string;
          quantity?: number;
          returned_on?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "logistics_loans_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "logistics_item_summary";
            referencedColumns: ["item_id"];
          },
          {
            foreignKeyName: "logistics_loans_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "logistics_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "logistics_loans_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "logistics_loans_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      logistics_reports: {
        Row: {
          created_at: string;
          created_by: string | null;
          happened_on: string;
          id: string;
          item_id: string;
          kind: Database["public"]["Enums"]["logistics_report_kind"];
          notes: string | null;
          quantity: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          happened_on: string;
          id?: string;
          item_id: string;
          kind: Database["public"]["Enums"]["logistics_report_kind"];
          notes?: string | null;
          quantity?: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          happened_on?: string;
          id?: string;
          item_id?: string;
          kind?: Database["public"]["Enums"]["logistics_report_kind"];
          notes?: string | null;
          quantity?: number;
        };
        Relationships: [
          {
            foreignKeyName: "logistics_reports_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "logistics_item_summary";
            referencedColumns: ["item_id"];
          },
          {
            foreignKeyName: "logistics_reports_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "logistics_items";
            referencedColumns: ["id"];
          },
        ];
      };
      management_members: {
        Row: {
          created_at: string;
          email: string | null;
          facebook_url: string | null;
          hide_email: boolean;
          hide_facebook: boolean;
          hide_phone: boolean;
          hide_photo: boolean;
          hide_whatsapp: boolean;
          id: string;
          name: string;
          phone: string | null;
          photo_path: string | null;
          player_id: string | null;
          player_photo_path: string | null;
          role: string;
          sort_order: number;
          updated_at: string;
          whatsapp: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: string | null;
          facebook_url?: string | null;
          hide_email?: boolean;
          hide_facebook?: boolean;
          hide_phone?: boolean;
          hide_photo?: boolean;
          hide_whatsapp?: boolean;
          id?: string;
          name: string;
          phone?: string | null;
          photo_path?: string | null;
          player_id?: string | null;
          player_photo_path?: string | null;
          role: string;
          sort_order?: number;
          updated_at?: string;
          whatsapp?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          facebook_url?: string | null;
          hide_email?: boolean;
          hide_facebook?: boolean;
          hide_phone?: boolean;
          hide_photo?: boolean;
          hide_whatsapp?: boolean;
          id?: string;
          name?: string;
          phone?: string | null;
          photo_path?: string | null;
          player_id?: string | null;
          player_photo_path?: string | null;
          role?: string;
          sort_order?: number;
          updated_at?: string;
          whatsapp?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "management_members_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "management_members_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      media_partners: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          logo_path: string | null;
          name: string;
          sort_order: number;
          updated_at: string;
          website_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          logo_path?: string | null;
          name: string;
          sort_order?: number;
          updated_at?: string;
          website_url?: string | null;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          logo_path?: string | null;
          name?: string;
          sort_order?: number;
          updated_at?: string;
          website_url?: string | null;
        };
        Relationships: [];
      };
      message_templates: {
        Row: {
          body: string;
          body_html: string | null;
          channel: Database["public"]["Enums"]["notification_channel"];
          id: string;
          name: string | null;
          purpose: string;
          subject: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          body_html?: string | null;
          channel: Database["public"]["Enums"]["notification_channel"];
          id?: string;
          name?: string | null;
          purpose?: string;
          subject?: string | null;
          updated_at?: string;
        };
        Update: {
          body?: string;
          body_html?: string | null;
          channel?: Database["public"]["Enums"]["notification_channel"];
          id?: string;
          name?: string | null;
          purpose?: string;
          subject?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      news_posts: {
        Row: {
          body: string | null;
          created_at: string;
          date_label: string | null;
          id: string;
          image_path: string | null;
          is_published: boolean;
          published_on: string;
          slug: string;
          summary: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          created_at?: string;
          date_label?: string | null;
          id?: string;
          image_path?: string | null;
          is_published?: boolean;
          published_on?: string;
          slug: string;
          summary: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          date_label?: string | null;
          id?: string;
          image_path?: string | null;
          is_published?: boolean;
          published_on?: string;
          slug?: string;
          summary?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      password_reset_requests: {
        Row: {
          email: string;
          id: number;
          requested_at: string;
        };
        ComputedFields: never;
        Insert: {
          email: string;
          id?: never;
          requested_at?: string;
        };
        Update: {
          email?: string;
          id?: never;
          requested_at?: string;
        };
        Relationships: [];
      };
      player_charges: {
        Row: {
          amount: number;
          charge_month: string | null;
          created_at: string;
          description: string;
          id: string;
          player_id: string;
          subscription_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          charge_month?: string | null;
          created_at?: string;
          description: string;
          id?: string;
          player_id: string;
          subscription_id?: string | null;
        };
        Update: {
          amount?: number;
          charge_month?: string | null;
          created_at?: string;
          description?: string;
          id?: string;
          player_id?: string;
          subscription_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "player_charges_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "player_charges_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "player_charges_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      player_transactions: {
        Row: {
          amount: number;
          carryover_id: string | null;
          created_at: string;
          for_month: string | null;
          id: string;
          kind: Database["public"]["Enums"]["player_transaction_kind"];
          note: string | null;
          paid_on: string;
          player_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          carryover_id?: string | null;
          created_at?: string;
          for_month?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["player_transaction_kind"];
          note?: string | null;
          paid_on?: string;
          player_id: string;
        };
        Update: {
          amount?: number;
          carryover_id?: string | null;
          created_at?: string;
          for_month?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["player_transaction_kind"];
          note?: string | null;
          paid_on?: string;
          player_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "player_transactions_carryover_id_fkey";
            columns: ["carryover_id"];
            isOneToOne: false;
            referencedRelation: "balance_carryovers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "player_transactions_carryover_id_fkey";
            columns: ["carryover_id"];
            isOneToOne: false;
            referencedRelation: "player_year_balances";
            referencedColumns: ["carried_in_id"];
          },
          {
            foreignKeyName: "player_transactions_carryover_id_fkey";
            columns: ["carryover_id"];
            isOneToOne: false;
            referencedRelation: "player_year_balances";
            referencedColumns: ["carried_out_id"];
          },
          {
            foreignKeyName: "player_transactions_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "player_transactions_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      players: {
        Row: {
          address: string | null;
          birth_date_manual: boolean;
          city: string | null;
          created_at: string;
          date_of_birth: string | null;
          email: string | null;
          first_name: string;
          id: string;
          is_active: boolean;
          is_wicketkeeper: boolean;
          jersey_number: number | null;
          last_name: string;
          leadership: Database["public"]["Enums"]["player_leadership"] | null;
          phone: string | null;
          photo_path: string | null;
          playing_role: Database["public"]["Enums"]["playing_role"] | null;
          playing_style: string | null;
          postal_code: string | null;
          reference_number: string;
          registered_at: string | null;
          registration_email_sent_at: string | null;
          registration_photo_path: string | null;
          selfie_path: string | null;
          show_in_squad: boolean;
          ssn: string | null;
          status: Database["public"]["Enums"]["player_status"];
          suomi_sports_id: string | null;
          updated_at: string;
          user_id: string | null;
          whatsapp: string | null;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          birth_date_manual?: boolean;
          city?: string | null;
          created_at?: string;
          date_of_birth?: string | null;
          email?: string | null;
          first_name: string;
          id?: string;
          is_active?: boolean;
          is_wicketkeeper?: boolean;
          jersey_number?: number | null;
          last_name: string;
          leadership?: Database["public"]["Enums"]["player_leadership"] | null;
          phone?: string | null;
          photo_path?: string | null;
          playing_role?: Database["public"]["Enums"]["playing_role"] | null;
          playing_style?: string | null;
          postal_code?: string | null;
          reference_number?: string;
          registered_at?: string | null;
          registration_email_sent_at?: string | null;
          registration_photo_path?: string | null;
          selfie_path?: string | null;
          show_in_squad?: boolean;
          ssn?: string | null;
          status?: Database["public"]["Enums"]["player_status"];
          suomi_sports_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
          whatsapp?: string | null;
        };
        Update: {
          address?: string | null;
          birth_date_manual?: boolean;
          city?: string | null;
          created_at?: string;
          date_of_birth?: string | null;
          email?: string | null;
          first_name?: string;
          id?: string;
          is_active?: boolean;
          is_wicketkeeper?: boolean;
          jersey_number?: number | null;
          last_name?: string;
          leadership?: Database["public"]["Enums"]["player_leadership"] | null;
          phone?: string | null;
          photo_path?: string | null;
          playing_role?: Database["public"]["Enums"]["playing_role"] | null;
          playing_style?: string | null;
          postal_code?: string | null;
          reference_number?: string;
          registered_at?: string | null;
          registration_email_sent_at?: string | null;
          registration_photo_path?: string | null;
          selfie_path?: string | null;
          show_in_squad?: boolean;
          ssn?: string | null;
          status?: Database["public"]["Enums"]["player_status"];
          suomi_sports_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
          whatsapp?: string | null;
        };
        Relationships: [];
      };
      public_speeches: {
        Row: {
          designation: string | null;
          management_member_id: string | null;
          person_name: string | null;
          photo_path: string | null;
          position: number;
          slot: number;
          speech: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          designation?: string | null;
          management_member_id?: string | null;
          person_name?: string | null;
          photo_path?: string | null;
          position?: number;
          slot: number;
          speech?: string | null;
          updated_at?: string;
        };
        Update: {
          designation?: string | null;
          management_member_id?: string | null;
          person_name?: string | null;
          photo_path?: string | null;
          position?: number;
          slot?: number;
          speech?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "public_speeches_management_member_id_fkey";
            columns: ["management_member_id"];
            isOneToOne: false;
            referencedRelation: "management_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "public_speeches_management_member_id_fkey";
            columns: ["management_member_id"];
            isOneToOne: false;
            referencedRelation: "management_public";
            referencedColumns: ["id"];
          },
        ];
      };
      public_squad: {
        Row: {
          display_name: string;
          is_wicketkeeper: boolean;
          leadership: Database["public"]["Enums"]["player_leadership"] | null;
          photo_path: string | null;
          player_id: string;
          playing_role: Database["public"]["Enums"]["playing_role"] | null;
          playing_style: string | null;
        };
        ComputedFields: never;
        Insert: {
          display_name: string;
          is_wicketkeeper?: boolean;
          leadership?: Database["public"]["Enums"]["player_leadership"] | null;
          photo_path?: string | null;
          player_id: string;
          playing_role?: Database["public"]["Enums"]["playing_role"] | null;
          playing_style?: string | null;
        };
        Update: {
          display_name?: string;
          is_wicketkeeper?: boolean;
          leadership?: Database["public"]["Enums"]["player_leadership"] | null;
          photo_path?: string | null;
          player_id?: string;
          playing_role?: Database["public"]["Enums"]["playing_role"] | null;
          playing_style?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "public_squad_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: true;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "public_squad_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: true;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          id: string;
          last_success_at: string | null;
          p256dh: string;
          user_agent: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          last_success_at?: string | null;
          p256dh: string;
          user_agent?: string | null;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          last_success_at?: string | null;
          p256dh?: string;
          user_agent?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      role_module_access: {
        Row: {
          allowed: boolean;
          module: string;
          role: Database["public"]["Enums"]["app_role"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allowed?: boolean;
          module: string;
          role: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
        };
        Update: {
          allowed?: boolean;
          module?: string;
          role?: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
        };
        Relationships: [];
      };
      site_menu_links: {
        Row: {
          created_at: string;
          highlight: boolean;
          id: string;
          is_visible: boolean;
          label: string;
          new_tab: boolean;
          sort_order: number;
          url: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          highlight?: boolean;
          id?: string;
          is_visible?: boolean;
          label: string;
          new_tab?: boolean;
          sort_order?: number;
          url: string;
        };
        Update: {
          created_at?: string;
          highlight?: boolean;
          id?: string;
          is_visible?: boolean;
          label?: string;
          new_tab?: boolean;
          sort_order?: number;
          url?: string;
        };
        Relationships: [];
      };
      sponsors: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          logo_path: string | null;
          name: string;
          sort_order: number;
          updated_at: string;
          website_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          logo_path?: string | null;
          name: string;
          sort_order?: number;
          updated_at?: string;
          website_url?: string | null;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          logo_path?: string | null;
          name?: string;
          sort_order?: number;
          updated_at?: string;
          website_url?: string | null;
        };
        Relationships: [];
      };
      subscription_members: {
        Row: {
          added_at: string;
          end_month: string | null;
          player_id: string;
          start_month: string;
          subscription_id: string;
        };
        ComputedFields: never;
        Insert: {
          added_at?: string;
          end_month?: string | null;
          player_id: string;
          start_month?: string;
          subscription_id: string;
        };
        Update: {
          added_at?: string;
          end_month?: string | null;
          player_id?: string;
          start_month?: string;
          subscription_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subscription_members_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: true;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "subscription_members_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: true;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscription_members_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      subscriptions: {
        Row: {
          amount: number;
          created_at: string;
          end_month: string | null;
          id: string;
          name: string;
          start_month: string;
          status: Database["public"]["Enums"]["subscription_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string;
          end_month?: string | null;
          id?: string;
          name: string;
          start_month?: string;
          status?: Database["public"]["Enums"]["subscription_status"];
          updated_at?: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          end_month?: string | null;
          id?: string;
          name?: string;
          start_month?: string;
          status?: Database["public"]["Enums"]["subscription_status"];
          updated_at?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          admin_role_id: string | null;
          created_at: string;
          is_active: boolean;
          role: Database["public"]["Enums"]["app_role"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          admin_role_id?: string | null;
          created_at?: string;
          is_active?: boolean;
          role: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          admin_role_id?: string | null;
          created_at?: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_roles_admin_role_id_fkey";
            columns: ["admin_role_id"];
            isOneToOne: false;
            referencedRelation: "admin_roles";
            referencedColumns: ["id"];
          },
        ];
      };
      work_task_assignees: {
        Row: {
          management_member_id: string | null;
          player_id: string;
          task_id: string;
        };
        ComputedFields: never;
        Insert: {
          management_member_id?: string | null;
          player_id: string;
          task_id: string;
        };
        Update: {
          management_member_id?: string | null;
          player_id?: string;
          task_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "work_task_assignees_management_member_id_fkey";
            columns: ["management_member_id"];
            isOneToOne: false;
            referencedRelation: "management_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "work_task_assignees_management_member_id_fkey";
            columns: ["management_member_id"];
            isOneToOne: false;
            referencedRelation: "management_public";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "work_task_assignees_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "work_task_assignees_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "work_task_assignees_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "work_tasks";
            referencedColumns: ["id"];
          },
        ];
      };
      work_task_reworks: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          note: string;
          previous_done_at: string | null;
          previous_done_by: string | null;
          previous_note: string | null;
          task_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          note: string;
          previous_done_at?: string | null;
          previous_done_by?: string | null;
          previous_note?: string | null;
          task_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          note?: string;
          previous_done_at?: string | null;
          previous_done_by?: string | null;
          previous_note?: string | null;
          task_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "work_task_reworks_previous_done_by_fkey";
            columns: ["previous_done_by"];
            isOneToOne: false;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "work_task_reworks_previous_done_by_fkey";
            columns: ["previous_done_by"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "work_task_reworks_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "work_tasks";
            referencedColumns: ["id"];
          },
        ];
      };
      work_tasks: {
        Row: {
          assignee_player_id: string | null;
          created_at: string;
          created_by: string | null;
          description: string | null;
          done_at: string | null;
          done_by: string | null;
          done_note: string | null;
          due_date: string | null;
          finished_at: string | null;
          finished_by_name: string | null;
          id: string;
          is_group: boolean;
          management_member_id: string | null;
          received_at: string | null;
          received_by: string | null;
          received_by_name: string | null;
          reviewed_at: string | null;
          status: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          assignee_player_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          done_at?: string | null;
          done_by?: string | null;
          done_note?: string | null;
          due_date?: string | null;
          finished_at?: string | null;
          finished_by_name?: string | null;
          id?: string;
          is_group?: boolean;
          management_member_id?: string | null;
          received_at?: string | null;
          received_by?: string | null;
          received_by_name?: string | null;
          reviewed_at?: string | null;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          assignee_player_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          done_at?: string | null;
          done_by?: string | null;
          done_note?: string | null;
          due_date?: string | null;
          finished_at?: string | null;
          finished_by_name?: string | null;
          id?: string;
          is_group?: boolean;
          management_member_id?: string | null;
          received_at?: string | null;
          received_by?: string | null;
          received_by_name?: string | null;
          reviewed_at?: string | null;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "work_tasks_assignee_player_id_fkey";
            columns: ["assignee_player_id"];
            isOneToOne: false;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "work_tasks_assignee_player_id_fkey";
            columns: ["assignee_player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "work_tasks_done_by_fkey";
            columns: ["done_by"];
            isOneToOne: false;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "work_tasks_done_by_fkey";
            columns: ["done_by"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "work_tasks_management_member_id_fkey";
            columns: ["management_member_id"];
            isOneToOne: false;
            referencedRelation: "management_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "work_tasks_management_member_id_fkey";
            columns: ["management_member_id"];
            isOneToOne: false;
            referencedRelation: "management_public";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      expense_entries: {
        Row: {
          amount: number | null;
          category: string | null;
          description: string | null;
          entry_date: string | null;
          id: string | null;
          source: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      income_entries: {
        Row: {
          amount: number | null;
          category: string | null;
          description: string | null;
          entry_date: string | null;
          id: string | null;
          source: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      logistics_item_summary: {
        Row: {
          available: number | null;
          category_id: string | null;
          damaged: number | null;
          item_id: string | null;
          lost: number | null;
          on_loan: number | null;
          total: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "logistics_items_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "logistics_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      management_public: {
        Row: {
          created_at: string | null;
          email: string | null;
          facebook_url: string | null;
          id: string | null;
          name: string | null;
          phone: string | null;
          photo_hidden: boolean | null;
          photo_path: string | null;
          player_id: string | null;
          player_photo_path: string | null;
          role: string | null;
          sort_order: number | null;
          updated_at: string | null;
          whatsapp: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          email?: never;
          facebook_url?: never;
          id?: string | null;
          name?: string | null;
          phone?: never;
          photo_hidden?: boolean | null;
          photo_path?: never;
          player_id?: string | null;
          player_photo_path?: never;
          role?: string | null;
          sort_order?: number | null;
          updated_at?: string | null;
          whatsapp?: never;
        };
        Update: {
          created_at?: string | null;
          email?: never;
          facebook_url?: never;
          id?: string | null;
          name?: string | null;
          phone?: never;
          photo_hidden?: boolean | null;
          photo_path?: never;
          player_id?: string | null;
          player_photo_path?: never;
          role?: string | null;
          sort_order?: number | null;
          updated_at?: string | null;
          whatsapp?: never;
        };
        Relationships: [
          {
            foreignKeyName: "management_members_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "player_balances";
            referencedColumns: ["player_id"];
          },
          {
            foreignKeyName: "management_members_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      player_balances: {
        Row: {
          loan_outstanding: number | null;
          owes: number | null;
          player_id: string | null;
          total_charged: number | null;
          total_loan_repaid: number | null;
          total_loaned: number | null;
          total_paid: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      player_year_balances: {
        Row: {
          balance: number | null;
          carried_in: number | null;
          carried_in_id: string | null;
          carried_out: number | null;
          carried_out_id: string | null;
          charges: number | null;
          loans: number | null;
          open_balance: number | null;
          payments: number | null;
          player_id: string | null;
          repayments: number | null;
          year: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
    };
    Functions: {
      approve_registration: {
        Args: {
          p_player_id: string;
          p_start_month?: string;
          p_subscription_id?: string;
        };
        Returns: undefined;
      };
      budget_months: {
        Args: { p_year: number };
        Returns: {
          actual_expense: number;
          actual_income: number;
          expected_subscriptions: number;
          is_closed: boolean;
          month: string;
          other_income: number;
          paying_players: number;
          unpaid_instalments: number;
        }[];
      };
      carry_forward_balances: {
        Args: { p_player_ids: string[]; p_year: number };
        Returns: number;
      };
      check_cron_secret: { Args: { p_secret: string }; Returns: boolean };
      club_payment_details: { Args: Record<PropertyKey, never>; Returns: Json };
      complete_work_task: {
        Args: { p_note: string; p_task_id: string };
        Returns: undefined;
      };
      email_secret_for_sending: {
        Args: { p_provider: Database["public"]["Enums"]["email_provider"] };
        Returns: string;
      };
      facebook_feed_disconnect: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      facebook_feed_get: { Args: Record<PropertyKey, never>; Returns: Json };
      facebook_feed_save: {
        Args: {
          p_connect?: boolean;
          p_error?: string;
          p_page_id?: string;
          p_page_name?: string;
          p_page_token?: string;
          p_posts?: Json;
        };
        Returns: undefined;
      };
      facebook_feed_status: { Args: Record<PropertyKey, never>; Returns: Json };
      generate_subscription_charges: {
        Args: { p_month?: string };
        Returns: number;
      };
      import_cricket_match: {
        Args: { p_match: Json; p_players: Json };
        Returns: string;
      };
      jersey_number_status: { Args: { p_number: number }; Returns: Json };
      my_modules: { Args: Record<PropertyKey, never>; Returns: string[] };
      my_player_id: { Args: Record<PropertyKey, never>; Returns: string };
      pay_expense_claim: {
        Args: {
          p_claim_id: string;
          p_paid_on: string;
          p_payment_receipt_path?: string;
        };
        Returns: string;
      };
      player_work_tasks: {
        Args: { p_player_id: string };
        Returns: {
          created_at: string;
          description: string;
          done_at: string;
          done_by_name: string;
          done_note: string;
          due_date: string;
          id: string;
          is_group: boolean;
          members: Json;
          reworks: Json;
          status: string;
          title: string;
        }[];
      };
      push_keys: {
        Args: Record<PropertyKey, never>;
        Returns: {
          private_key: string;
          public_key: string;
        }[];
      };
      push_public_key: { Args: Record<PropertyKey, never>; Returns: string };
      reject_registration: { Args: { p_player_id: string }; Returns: undefined };
      reorder_achievements: { Args: { p_ids: string[] }; Returns: undefined };
      request_work_task_rework: {
        Args: { p_note: string; p_task_id: string };
        Returns: undefined;
      };
      save_push_keys: {
        Args: { p_private: string; p_public: string };
        Returns: undefined;
      };
      save_push_subscription: {
        Args: {
          p_auth: string;
          p_endpoint: string;
          p_p256dh: string;
          p_user_agent: string;
        };
        Returns: undefined;
      };
      set_best_achievement: {
        Args: { p_achievement_id: string };
        Returns: undefined;
      };
      set_cricket_name_link: {
        Args: { p_player_id: string; p_source_player_id: number };
        Returns: undefined;
      };
      set_email_secret: {
        Args: {
          p_provider: Database["public"]["Enums"]["email_provider"];
          p_secret: string;
        };
        Returns: undefined;
      };
      set_my_photo: { Args: { p_path: string }; Returns: string };
      set_player_birthday: {
        Args: { p_date: string; p_player_id: string };
        Returns: string;
      };
      set_player_subscription: {
        Args: {
          p_end_month?: string;
          p_player_id: string;
          p_start_month?: string;
          p_subscription_id: string;
        };
        Returns: number;
      };
      set_speech_preview_chars: {
        Args: { p_chars: number };
        Returns: undefined;
      };
      submit_contact_message: {
        Args: {
          p_email: string;
          p_message: string;
          p_name: string;
          p_phone: string;
          p_subject: string;
        };
        Returns: string;
      };
      submit_form: {
        Args: { p_answers: Json; p_form_id: string };
        Returns: string;
      };
      sync_management_from_players: {
        Args: { p_member_id?: string };
        Returns: Json;
      };
      upcoming_birthdays: {
        Args: { p_limit?: number };
        Returns: {
          date_of_birth: string;
          days_until: number;
          first_name: string;
          last_name: string;
          next_birthday: string;
          photo_path: string;
          player_id: string;
          turning: number;
        }[];
      };
      update_my_profile: {
        Args: {
          p_address: string;
          p_city: string;
          p_is_wicketkeeper: boolean;
          p_jersey_number?: number;
          p_phone: string;
          p_playing_role: Database["public"]["Enums"]["playing_role"];
          p_playing_style: string;
          p_postal_code: string;
          p_suomi_sports_id: string;
          p_whatsapp: string;
        };
        Returns: undefined;
      };
      user_can_access: {
        Args: { p_module: string; p_user: string };
        Returns: boolean;
      };
      users_with_module: { Args: { p_module: string }; Returns: string[] };
    };
    Enums: {
      app_role: "super_admin" | "admin" | "player";
      email_provider: "gmail" | "resend";
      event_kind: "match" | "tournament";
      expense_claim_status: "pending" | "paid" | "rejected";
      logistics_report_kind: "damaged" | "lost";
      notification_channel: "email" | "whatsapp";
      player_leadership: "captain" | "vice_captain";
      player_status: "pending" | "approved" | "rejected";
      player_transaction_kind: "monthly_payment" | "one_time_payment" | "loan" | "loan_repayment";
      playing_role: "batter" | "all_rounder" | "bowler";
      subscription_status: "active" | "paused" | "ended";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["super_admin", "admin", "player"],
      email_provider: ["gmail", "resend"],
      event_kind: ["match", "tournament"],
      expense_claim_status: ["pending", "paid", "rejected"],
      logistics_report_kind: ["damaged", "lost"],
      notification_channel: ["email", "whatsapp"],
      player_leadership: ["captain", "vice_captain"],
      player_status: ["pending", "approved", "rejected"],
      player_transaction_kind: ["monthly_payment", "one_time_payment", "loan", "loan_repayment"],
      playing_role: ["batter", "all_rounder", "bowler"],
      subscription_status: ["active", "paused", "ended"],
    },
  },
} as const;
