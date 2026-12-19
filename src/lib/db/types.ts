
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ai_usage": {
                  Row: {
                    "bucket": string,"count": number,"created_at": string,"day": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket": string,"count"?: number,"created_at"?: string,"day": string,"user_id"?: string
                  }
                  Update: {
                    "bucket"?: string,"count"?: number,"created_at"?: string,"day"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"bank_pending": {
                  Row: {
                    "amount": number,"created_at": string,"id": string,"kind": string,"note": string,"occurred_on": string,"user_id": string,"word": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: string,"kind": string,"note"?: string,"occurred_on": string,"user_id"?: string,"word"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: string,"kind"?: string,"note"?: string,"occurred_on"?: string,"user_id"?: string,"word"?: string
                  }
                  Relationships: [
                    
                  ]
                },"cards": {
                  Row: {
                    "created_at": string,"due_day": number | null,"id": string,"late_rate_bp": number,"name": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"due_day"?: number | null,"id"?: string,"late_rate_bp"?: number,"name": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"due_day"?: number | null,"id"?: string,"late_rate_bp"?: number,"name"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"categories": {
                  Row: {
                    "created_at": string,"icon": string,"id": string,"kind": string,"monthly_budget": number | null,"name": string,"system_key": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"icon"?: string,"id"?: string,"kind": string,"monthly_budget"?: number | null,"name": string,"system_key"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"icon"?: string,"id"?: string,"kind"?: string,"monthly_budget"?: number | null,"name"?: string,"system_key"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"debt_events": {
                  Row: {
                    "amount": number,"cash": boolean,"created_at": string,"debt_id": string,"id": string,"interest_part": number,"kind": string,"note": string,"on_date": string,"principal_part": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"cash"?: boolean,"created_at"?: string,"debt_id": string,"id"?: string,"interest_part": number,"kind": string,"note"?: string,"on_date": string,"principal_part": number,"user_id"?: string
                  }
                  Update: {
                    "amount"?: number,"cash"?: boolean,"created_at"?: string,"debt_id"?: string,"id"?: string,"interest_part"?: number,"kind"?: string,"note"?: string,"on_date"?: string,"principal_part"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "debt_events_debt_id_user_id_fkey"
      columns: ["debt_id","user_id"]
isOneToOne: false
      referencedRelation: "debts"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"debts": {
                  Row: {
                    "card_id": string | null,"cash": boolean,"created_at": string,"direction": string,"due_date": string | null,"held": boolean,"id": string,"note": string,"person": string,"principal": number,"purchase_transaction_id": string | null,"rate_bp": number,"start_date": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "card_id"?: string | null,"cash"?: boolean,"created_at"?: string,"direction": string,"due_date"?: string | null,"held"?: boolean,"id"?: string,"note"?: string,"person": string,"principal": number,"purchase_transaction_id"?: string | null,"rate_bp"?: number,"start_date": string,"user_id"?: string
                  }
                  Update: {
                    "card_id"?: string | null,"cash"?: boolean,"created_at"?: string,"direction"?: string,"due_date"?: string | null,"held"?: boolean,"id"?: string,"note"?: string,"person"?: string,"principal"?: number,"purchase_transaction_id"?: string | null,"rate_bp"?: number,"start_date"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "debts_card_fk"
      columns: ["card_id","user_id"]
isOneToOne: false
      referencedRelation: "cards"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "debts_purchase_fk"
      columns: ["purchase_transaction_id","user_id"]
isOneToOne: false
      referencedRelation: "transactions"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"ingest_tokens": {
                  Row: {
                    "created_at": string,"token_hash": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"token_hash": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"token_hash"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"month_notes": {
                  Row: {
                    "body": string,"created_at": string,"month": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"month": string,"user_id"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"month"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"ingest_review_all": boolean,"ingest_skip_words": (string)[],"is_demo": boolean,"monthly_budget": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ingest_review_all"?: boolean,"ingest_skip_words"?: (string)[],"is_demo"?: boolean,"monthly_budget"?: number | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"ingest_review_all"?: boolean,"ingest_skip_words"?: (string)[],"is_demo"?: boolean,"monthly_budget"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"recurring_items": {
                  Row: {
                    "active": boolean,"amount": number,"category_id": string,"created_at": string,"day_of_month": number,"id": string,"kind": string,"note": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"amount": number,"category_id": string,"created_at"?: string,"day_of_month": number,"id"?: string,"kind": string,"note"?: string,"user_id"?: string
                  }
                  Update: {
                    "active"?: boolean,"amount"?: number,"category_id"?: string,"created_at"?: string,"day_of_month"?: number,"id"?: string,"kind"?: string,"note"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recurring_items_category_id_user_id_kind_fkey"
      columns: ["category_id","user_id","kind"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id","user_id","kind"]
    }
                  ]
                },"savings_moves": {
                  Row: {
                    "amount": number,"auto": boolean,"created_at": string,"direction": string,"id": string,"note": string,"occurred_on": string,"user_id": string,"wallet_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"auto"?: boolean,"created_at"?: string,"direction": string,"id"?: string,"note"?: string,"occurred_on": string,"user_id"?: string,"wallet_id": string
                  }
                  Update: {
                    "amount"?: number,"auto"?: boolean,"created_at"?: string,"direction"?: string,"id"?: string,"note"?: string,"occurred_on"?: string,"user_id"?: string,"wallet_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "savings_moves_wallet_id_user_id_fkey"
      columns: ["wallet_id","user_id"]
isOneToOne: false
      referencedRelation: "wallets"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"transactions": {
                  Row: {
                    "amount": number,"category_id": string,"created_at": string,"debt_event_id": string | null,"id": string,"kind": string,"note": string,"occurred_on": string,"off_balance": boolean,"receipt_path": string | null,"recurring_item_id": string | null,"source": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"category_id": string,"created_at"?: string,"debt_event_id"?: string | null,"id"?: string,"kind": string,"note"?: string,"occurred_on": string,"off_balance"?: boolean,"receipt_path"?: string | null,"recurring_item_id"?: string | null,"source": string,"user_id"?: string
                  }
                  Update: {
                    "amount"?: number,"category_id"?: string,"created_at"?: string,"debt_event_id"?: string | null,"id"?: string,"kind"?: string,"note"?: string,"occurred_on"?: string,"off_balance"?: boolean,"receipt_path"?: string | null,"recurring_item_id"?: string | null,"source"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "transactions_category_id_user_id_kind_fkey"
      columns: ["category_id","user_id","kind"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id","user_id","kind"]
    },{
      foreignKeyName: "transactions_debt_event_id_user_id_fkey"
      columns: ["debt_event_id","user_id"]
isOneToOne: false
      referencedRelation: "debt_events"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "transactions_recurring_item_id_user_id_fkey"
      columns: ["recurring_item_id","user_id"]
isOneToOne: false
      referencedRelation: "recurring_items"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"wallets": {
                  Row: {
                    "accrued_on": string | null,"created_at": string,"goal_amount": number | null,"goal_date": string | null,"id": string,"kind": string,"name": string,"opened_on": string,"opening_balance": number,"rate_bp": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accrued_on"?: string | null,"created_at"?: string,"goal_amount"?: number | null,"goal_date"?: string | null,"id"?: string,"kind": string,"name": string,"opened_on": string,"opening_balance": number,"rate_bp"?: number | null,"user_id"?: string
                  }
                  Update: {
                    "accrued_on"?: string | null,"created_at"?: string,"goal_amount"?: number | null,"goal_date"?: string | null,"id"?: string,"kind"?: string,"name"?: string,"opened_on"?: string,"opening_balance"?: number,"rate_bp"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "check_savings_wallet":
{ Args: { "p_wallet": string }; Returns: undefined
                           },
"commit_entry":
{ Args: { "p_plan": Json }; Returns: (string)[]
                           },
"consume_ai_quota":
{ Args: { "p_bucket": string,"p_day": string }; Returns: boolean
                           },
"consume_bank_quota":
{ Args: { "p_day": string,"p_user": string }; Returns: boolean
                           },
"default_categories":
{ Args: Record<PropertyKey, never>; Returns: {
              "icon": string,"kind": string,"name": string,"system_key": string
            }[]
                           },
"replace_debt_events":
{ Args: { "p_drop": (string)[],"p_plan": Json }; Returns: (string)[]
                           },
"reset_demo_user":
{ Args: { "p_seed": Json,"p_user": string }; Returns: undefined
                           },
"restore_bundle":
{ Args: { "p_bundle": Json }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
