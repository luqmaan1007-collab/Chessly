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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      multiplayer_games: {
        Row: {
          black_checks: number
          black_country: string
          black_elo: number
          black_name: string
          black_player_id: string | null
          black_time_ms: number
          created_at: string
          current_fen: string
          id: string
          initial_fen: string
          last_move_at: string | null
          mode: string
          moves: NonNullable<Json>
          result_reason: string | null
          room_code: string
          status: string
          time_control: string
          updated_at: string
          white_checks: number
          white_country: string
          white_elo: number
          white_name: string
          white_player_id: string | null
          white_time_ms: number
          winner: string | null
        }
        ComputedFields: never
        Insert: {
          black_checks?: number
          black_country?: string
          black_elo?: number
          black_name?: string
          black_player_id?: string | null
          black_time_ms?: number
          created_at?: string
          current_fen?: string
          id?: string
          initial_fen?: string
          last_move_at?: string | null
          mode?: string
          moves?: NonNullable<Json>
          result_reason?: string | null
          room_code: string
          status?: string
          time_control?: string
          updated_at?: string
          white_checks?: number
          white_country?: string
          white_elo?: number
          white_name?: string
          white_player_id?: string | null
          white_time_ms?: number
          winner?: string | null
        }
        Update: {
          black_checks?: number
          black_country?: string
          black_elo?: number
          black_name?: string
          black_player_id?: string | null
          black_time_ms?: number
          created_at?: string
          current_fen?: string
          id?: string
          initial_fen?: string
          last_move_at?: string | null
          mode?: string
          moves?: NonNullable<Json>
          result_reason?: string | null
          room_code?: string
          status?: string
          time_control?: string
          updated_at?: string
          white_checks?: number
          white_country?: string
          white_elo?: number
          white_name?: string
          white_player_id?: string | null
          white_time_ms?: number
          winner?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          country: string
          created_at: string
          display_name: string
          draws: number
          elo_blitz: number
          elo_bullet: number
          elo_classical: number
          elo_fischer: number
          elo_rapid: number
          games_played: number
          id: string
          losses: number
          updated_at: string
          wins: number
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          country?: string
          created_at?: string
          display_name?: string
          draws?: number
          elo_blitz?: number
          elo_bullet?: number
          elo_classical?: number
          elo_fischer?: number
          elo_rapid?: number
          games_played?: number
          id: string
          losses?: number
          updated_at?: string
          wins?: number
        }
        Update: {
          avatar_url?: string | null
          country?: string
          created_at?: string
          display_name?: string
          draws?: number
          elo_blitz?: number
          elo_bullet?: number
          elo_classical?: number
          elo_fischer?: number
          elo_rapid?: number
          games_played?: number
          id?: string
          losses?: number
          updated_at?: string
          wins?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
