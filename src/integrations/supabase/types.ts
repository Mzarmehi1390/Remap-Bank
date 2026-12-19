export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          entity: string | null;
          entity_id: string | null;
          id: string;
          meta: Json | null;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          entity?: string | null;
          entity_id?: string | null;
          id?: string;
          meta?: Json | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          entity?: string | null;
          entity_id?: string | null;
          id?: string;
          meta?: Json | null;
        };
        Relationships: [];
      };
      brands: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          name_en: string | null;
          slug: string;
          sort_order: number;
        };
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          name_en?: string | null;
          slug: string;
          sort_order?: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          name_en?: string | null;
          slug?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      cart_items: {
        Row: {
          created_at: string;
          id: string;
          product_id: string;
          quantity: number;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          product_id: string;
          quantity?: number;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          product_id?: string;
          quantity?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cart_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cart_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products_public";
            referencedColumns: ["id"];
          },
        ];
      };
      categories: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          slug: string;
          sort_order: number;
          subtitle: string | null;
        };
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          slug: string;
          sort_order?: number;
          subtitle?: string | null;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          slug?: string;
          sort_order?: number;
          subtitle?: string | null;
        };
        Relationships: [];
      };
      contact_messages: {
        Row: {
          created_at: string;
          email: string | null;
          id: string;
          is_read: boolean;
          message: string;
          mobile: string | null;
          name: string;
          subject: string | null;
          user_id: string | null;
        };
        Insert: {
          created_at?: string;
          email?: string | null;
          id?: string;
          is_read?: boolean;
          message: string;
          mobile?: string | null;
          name: string;
          subject?: string | null;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          id?: string;
          is_read?: boolean;
          message?: string;
          mobile?: string | null;
          name?: string;
          subject?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      coupons: {
        Row: {
          code: string;
          created_at: string;
          expires_at: string | null;
          id: string;
          is_active: boolean;
          max_uses: number | null;
          min_total: number;
          starts_at: string | null;
          type: Database["public"]["Enums"]["coupon_type"];
          used_count: number;
          value: number;
        };
        Insert: {
          code: string;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          is_active?: boolean;
          max_uses?: number | null;
          min_total?: number;
          starts_at?: string | null;
          type: Database["public"]["Enums"]["coupon_type"];
          used_count?: number;
          value: number;
        };
        Update: {
          code?: string;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          is_active?: boolean;
          max_uses?: number | null;
          min_total?: number;
          starts_at?: string | null;
          type?: Database["public"]["Enums"]["coupon_type"];
          used_count?: number;
          value?: number;
        };
        Relationships: [];
      };
      download_logs: {
        Row: {
          created_at: string;
          id: string;
          ip: string | null;
          order_item_id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          ip?: string | null;
          order_item_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          ip?: string | null;
          order_item_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "download_logs_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
        ];
      };
      faqs: {
        Row: {
          answer: string;
          id: string;
          is_published: boolean;
          question: string;
          sort_order: number;
        };
        Insert: {
          answer: string;
          id?: string;
          is_published?: boolean;
          question: string;
          sort_order?: number;
        };
        Update: {
          answer?: string;
          id?: string;
          is_published?: boolean;
          question?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      order_items: {
        Row: {
          created_at: string;
          download_count: number;
          download_expires_at: string | null;
          download_limit: number;
          id: string;
          order_id: string;
          product_id: string | null;
          quantity: number;
          title: string;
          unit_price: number;
        };
        Insert: {
          created_at?: string;
          download_count?: number;
          download_expires_at?: string | null;
          download_limit?: number;
          id?: string;
          order_id: string;
          product_id?: string | null;
          quantity?: number;
          title: string;
          unit_price: number;
        };
        Update: {
          created_at?: string;
          download_count?: number;
          download_expires_at?: string | null;
          download_limit?: number;
          id?: string;
          order_id?: string;
          product_id?: string | null;
          quantity?: number;
          title?: string;
          unit_price?: number;
        };
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products_public";
            referencedColumns: ["id"];
          },
        ];
      };
      orders: {
        Row: {
          admin_note: string | null;
          cancelled_at: string | null;
          coupon_code: string | null;
          coupon_id: string | null;
          created_at: string;
          customer_email: string | null;
          customer_mobile: string;
          customer_name: string;
          discount: number;
          id: string;
          note: string | null;
          order_number: number;
          paid_at: string | null;
          status: Database["public"]["Enums"]["order_status"];
          subtotal: number;
          total: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          admin_note?: string | null;
          cancelled_at?: string | null;
          coupon_code?: string | null;
          coupon_id?: string | null;
          created_at?: string;
          customer_email?: string | null;
          customer_mobile: string;
          customer_name: string;
          discount?: number;
          id?: string;
          note?: string | null;
          order_number?: number;
          paid_at?: string | null;
          status?: Database["public"]["Enums"]["order_status"];
          subtotal: number;
          total: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          admin_note?: string | null;
          cancelled_at?: string | null;
          coupon_code?: string | null;
          coupon_id?: string | null;
          created_at?: string;
          customer_email?: string | null;
          customer_mobile?: string;
          customer_name?: string;
          discount?: number;
          id?: string;
          note?: string | null;
          order_number?: number;
          paid_at?: string | null;
          status?: Database["public"]["Enums"]["order_status"];
          subtotal?: number;
          total?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "orders_coupon_id_fkey";
            columns: ["coupon_id"];
            isOneToOne: false;
            referencedRelation: "coupons";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          amount: number;
          authority: string | null;
          card_pan: string | null;
          created_at: string;
          gateway: string;
          id: string;
          order_id: string;
          raw: Json | null;
          ref_id: string | null;
          status: Database["public"]["Enums"]["payment_status"];
          verified_at: string | null;
        };
        Insert: {
          amount: number;
          authority?: string | null;
          card_pan?: string | null;
          created_at?: string;
          gateway?: string;
          id?: string;
          order_id: string;
          raw?: Json | null;
          ref_id?: string | null;
          status?: Database["public"]["Enums"]["payment_status"];
          verified_at?: string | null;
        };
        Update: {
          amount?: number;
          authority?: string | null;
          card_pan?: string | null;
          created_at?: string;
          gateway?: string;
          id?: string;
          order_id?: string;
          raw?: Json | null;
          ref_id?: string | null;
          status?: Database["public"]["Enums"]["payment_status"];
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      product_groups: {
        Row: {
          id: string;
          label: string;
          slug: string;
          sort_order: number;
        };
        Insert: {
          id?: string;
          label: string;
          slug: string;
          sort_order?: number;
        };
        Update: {
          id?: string;
          label?: string;
          slug?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      products: {
        Row: {
          brand_id: string;
          category_id: string;
          compare_at_price: number | null;
          created_at: string;
          description: string | null;
          download_days: number;
          download_limit: number;
          file_name: string | null;
          file_path: string | null;
          file_size: number | null;
          group_slugs: string[];
          id: string;
          image_path: string | null;
          is_featured: boolean;
          model: string | null;
          price: number;
          search_text: string | null;
          slug: string;
          sold_count: number;
          status: Database["public"]["Enums"]["product_status"];
          stock: number | null;
          title: string;
          updated_at: string;
          vehicle: string | null;
        };
        Insert: {
          brand_id: string;
          category_id: string;
          compare_at_price?: number | null;
          created_at?: string;
          description?: string | null;
          download_days?: number;
          download_limit?: number;
          file_name?: string | null;
          file_path?: string | null;
          file_size?: number | null;
          group_slugs?: string[];
          id?: string;
          image_path?: string | null;
          is_featured?: boolean;
          model?: string | null;
          price: number;
          search_text?: string | null;
          slug: string;
          sold_count?: number;
          status?: Database["public"]["Enums"]["product_status"];
          stock?: number | null;
          title: string;
          updated_at?: string;
          vehicle?: string | null;
        };
        Update: {
          brand_id?: string;
          category_id?: string;
          compare_at_price?: number | null;
          created_at?: string;
          description?: string | null;
          download_days?: number;
          download_limit?: number;
          file_name?: string | null;
          file_path?: string | null;
          file_size?: number | null;
          group_slugs?: string[];
          id?: string;
          image_path?: string | null;
          is_featured?: boolean;
          model?: string | null;
          price?: number;
          search_text?: string | null;
          slug?: string;
          sold_count?: number;
          status?: Database["public"]["Enums"]["product_status"];
          stock?: number | null;
          title?: string;
          updated_at?: string;
          vehicle?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "products_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          email: string | null;
          full_name: string | null;
          id: string;
          is_active: boolean;
          mobile: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id: string;
          is_active?: boolean;
          mobile?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id?: string;
          is_active?: boolean;
          mobile?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      site_settings: {
        Row: {
          key: string;
          updated_at: string;
          value: Json;
        };
        Insert: {
          key: string;
          updated_at?: string;
          value: Json;
        };
        Update: {
          key?: string;
          updated_at?: string;
          value?: Json;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      wishlist_items: {
        Row: {
          created_at: string;
          id: string;
          product_id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          product_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          product_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "wishlist_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wishlist_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products_public";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      products_public: {
        Row: {
          brand_id: string | null;
          category_id: string | null;
          compare_at_price: number | null;
          created_at: string | null;
          description: string | null;
          download_days: number | null;
          download_limit: number | null;
          file_name: string | null;
          file_size: number | null;
          group_slugs: string[] | null;
          id: string | null;
          image_path: string | null;
          is_featured: boolean | null;
          model: string | null;
          price: number | null;
          slug: string | null;
          sold_count: number | null;
          status: Database["public"]["Enums"]["product_status"] | null;
          stock: number | null;
          title: string | null;
          updated_at: string | null;
          vehicle: string | null;
        };
        Insert: {
          brand_id?: string | null;
          category_id?: string | null;
          compare_at_price?: number | null;
          created_at?: string | null;
          description?: string | null;
          download_days?: number | null;
          download_limit?: number | null;
          file_name?: string | null;
          file_size?: number | null;
          group_slugs?: string[] | null;
          id?: string | null;
          image_path?: string | null;
          is_featured?: boolean | null;
          model?: string | null;
          price?: number | null;
          slug?: string | null;
          sold_count?: number | null;
          status?: Database["public"]["Enums"]["product_status"] | null;
          stock?: number | null;
          title?: string | null;
          updated_at?: string | null;
          vehicle?: string | null;
        };
        Update: {
          brand_id?: string | null;
          category_id?: string | null;
          compare_at_price?: number | null;
          created_at?: string | null;
          description?: string | null;
          download_days?: number | null;
          download_limit?: number | null;
          file_name?: string | null;
          file_size?: number | null;
          group_slugs?: string[] | null;
          id?: string | null;
          image_path?: string | null;
          is_featured?: boolean | null;
          model?: string | null;
          price?: number | null;
          slug?: string | null;
          sold_count?: number | null;
          status?: Database["public"]["Enums"]["product_status"] | null;
          stock?: number | null;
          title?: string | null;
          updated_at?: string | null;
          vehicle?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "products_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_admin: { Args: never; Returns: boolean };
    };
    Enums: {
      app_role: "admin" | "user";
      coupon_type: "percent" | "fixed";
      order_status: "pending_payment" | "paid" | "cancelled" | "failed";
      payment_status: "started" | "verified" | "failed";
      product_status: "draft" | "published" | "archived";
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
      app_role: ["admin", "user"],
      coupon_type: ["percent", "fixed"],
      order_status: ["pending_payment", "paid", "cancelled", "failed"],
      payment_status: ["started", "verified", "failed"],
      product_status: ["draft", "published", "archived"],
    },
  },
} as const;
