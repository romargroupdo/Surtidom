
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "addresses": {
                  Row: {
                    "created_at": string,"house_number": string,"id": string,"is_default": boolean,"label": string,"latitude": number | null,"longitude": number | null,"municipality_code": string,"phone": string,"postal_code": string | null,"province_code": string,"recipient_document": string | null,"reference": string,"sector": string,"street": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"house_number": string,"id"?: string,"is_default"?: boolean,"label"?: string,"latitude"?: number | null,"longitude"?: number | null,"municipality_code": string,"phone": string,"postal_code"?: string | null,"province_code": string,"recipient_document"?: string | null,"reference": string,"sector": string,"street": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"house_number"?: string,"id"?: string,"is_default"?: boolean,"label"?: string,"latitude"?: number | null,"longitude"?: number | null,"municipality_code"?: string,"phone"?: string,"postal_code"?: string | null,"province_code"?: string,"recipient_document"?: string | null,"reference"?: string,"sector"?: string,"street"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "addresses_municipality_code_province_code_fkey"
      columns: ["municipality_code","province_code"]
isOneToOne: false
      referencedRelation: "municipalities"
      referencedColumns: ["code","province_code"]
    },{
      foreignKeyName: "addresses_province_code_fkey"
      columns: ["province_code"]
isOneToOne: false
      referencedRelation: "provinces"
      referencedColumns: ["code"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"after": Json | null,"before": Json | null,"created_at": string,"id": number,"row_id": string,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"id"?: never,"row_id": string,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"id"?: never,"row_id"?: string,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"banners": {
                  Row: {
                    "body": string,"button_label": string,"ends_at": string | null,"id": string,"image_path": string | null,"is_active": boolean,"is_example": boolean,"link": string,"sort_order": number,"starts_at": string | null,"title": string,"tone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"button_label"?: string,"ends_at"?: string | null,"id"?: string,"image_path"?: string | null,"is_active"?: boolean,"is_example"?: boolean,"link"?: string,"sort_order"?: number,"starts_at"?: string | null,"title": string,"tone"?: string
                  }
                  Update: {
                    "body"?: string,"button_label"?: string,"ends_at"?: string | null,"id"?: string,"image_path"?: string | null,"is_active"?: boolean,"is_example"?: boolean,"link"?: string,"sort_order"?: number,"starts_at"?: string | null,"title"?: string,"tone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"brands": {
                  Row: {
                    "id": string,"name": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name": string,"slug": string
                  }
                  Update: {
                    "id"?: string,"name"?: string,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"bundle_items": {
                  Row: {
                    "bundle_variant_id": string,"component_variant_id": string,"quantity": number
                  }
                  ComputedFields: never
                  Insert: {
                    "bundle_variant_id": string,"component_variant_id": string,"quantity": number
                  }
                  Update: {
                    "bundle_variant_id"?: string,"component_variant_id"?: string,"quantity"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "bundle_items_bundle_variant_id_fkey"
      columns: ["bundle_variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bundle_items_component_variant_id_fkey"
      columns: ["component_variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"business_prices": {
                  Row: {
                    "business_id": string,"ends_at": string | null,"id": string,"price_cents": number,"starts_at": string,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"ends_at"?: string | null,"id"?: string,"price_cents": number,"starts_at"?: string,"variant_id": string
                  }
                  Update: {
                    "business_id"?: string,"ends_at"?: string | null,"id"?: string,"price_cents"?: number,"starts_at"?: string,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "business_prices_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "business_prices_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"businesses": {
                  Row: {
                    "address": string,"business_type": string,"created_at": string,"id": string,"name": string,"phone": string,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["business_status"],"tax_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"business_type": string,"created_at"?: string,"id"?: string,"name": string,"phone": string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["business_status"],"tax_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "address"?: string,"business_type"?: string,"created_at"?: string,"id"?: string,"name"?: string,"phone"?: string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["business_status"],"tax_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"cart_items": {
                  Row: {
                    "cart_id": string,"quantity": number,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cart_id": string,"quantity": number,"variant_id": string
                  }
                  Update: {
                    "cart_id"?: string,"quantity"?: number,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cart_items_cart_id_fkey"
      columns: ["cart_id"]
isOneToOne: false
      referencedRelation: "carts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cart_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"carts": {
                  Row: {
                    "id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"categories": {
                  Row: {
                    "icon": string,"id": string,"is_active": boolean,"name": string,"slug": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "icon"?: string,"id"?: string,"is_active"?: boolean,"name": string,"slug": string,"sort_order"?: number
                  }
                  Update: {
                    "icon"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"slug"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"coupon_redemptions": {
                  Row: {
                    "coupon_id": string,"created_at": string,"id": string,"order_id": string,"phone": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "coupon_id": string,"created_at"?: string,"id"?: string,"order_id": string,"phone": string,"user_id"?: string | null
                  }
                  Update: {
                    "coupon_id"?: string,"created_at"?: string,"id"?: string,"order_id"?: string,"phone"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "coupon_redemptions_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"coupons": {
                  Row: {
                    "code": string,"ends_at": string | null,"id": string,"is_active": boolean,"max_uses": number | null,"max_uses_per_customer": number,"min_subtotal_cents": number,"starts_at": string,"type": Database["public"]['Enums']["coupon_type"],"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"ends_at"?: string | null,"id"?: string,"is_active"?: boolean,"max_uses"?: number | null,"max_uses_per_customer"?: number,"min_subtotal_cents"?: number,"starts_at"?: string,"type": Database["public"]['Enums']["coupon_type"],"value"?: number
                  }
                  Update: {
                    "code"?: string,"ends_at"?: string | null,"id"?: string,"is_active"?: boolean,"max_uses"?: number | null,"max_uses_per_customer"?: number,"min_subtotal_cents"?: number,"starts_at"?: string,"type"?: Database["public"]['Enums']["coupon_type"],"value"?: number
                  }
                  Relationships: [
                    
                  ]
                },"favorites": {
                  Row: {
                    "created_at": string,"product_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"product_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"product_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "favorites_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"fiscal_documents": {
                  Row: {
                    "created_at": string,"id": string,"order_id": string,"provider": string | null,"provider_reference": string | null,"requested_type": string,"status": Database["public"]['Enums']["fiscal_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"order_id": string,"provider"?: string | null,"provider_reference"?: string | null,"requested_type": string,"status"?: Database["public"]['Enums']["fiscal_status"]
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"order_id"?: string,"provider"?: string | null,"provider_reference"?: string | null,"requested_type"?: string,"status"?: Database["public"]['Enums']["fiscal_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "fiscal_documents_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"help_pages": {
                  Row: {
                    "content": string,"is_draft": boolean,"slug": string,"sort_order": number,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"is_draft"?: boolean,"slug": string,"sort_order"?: number,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "content"?: string,"is_draft"?: boolean,"slug"?: string,"sort_order"?: number,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"inventory_levels": {
                  Row: {
                    "min_stock": number,"on_hand": number,"reserved": number,"updated_at": string,"variant_id": string,"warehouse_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "min_stock"?: number,"on_hand"?: number,"reserved"?: number,"updated_at"?: string,"variant_id": string,"warehouse_id": string
                  }
                  Update: {
                    "min_stock"?: number,"on_hand"?: number,"reserved"?: number,"updated_at"?: string,"variant_id"?: string,"warehouse_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_levels_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_levels_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_movements": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": number,"order_id": string | null,"quantity": number,"reason": string | null,"transfer_id": string | null,"type": Database["public"]['Enums']["movement_type"],"variant_id": string,"warehouse_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: never,"order_id"?: string | null,"quantity": number,"reason"?: string | null,"transfer_id"?: string | null,"type": Database["public"]['Enums']["movement_type"],"variant_id": string,"warehouse_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: never,"order_id"?: string | null,"quantity"?: number,"reason"?: string | null,"transfer_id"?: string | null,"type"?: Database["public"]['Enums']["movement_type"],"variant_id"?: string,"warehouse_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_movements_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_transfer_id_fkey"
      columns: ["transfer_id"]
isOneToOne: false
      referencedRelation: "stock_transfers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"juyendo_events": {
                  Row: {
                    "id": string,"received_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"received_at"?: string
                  }
                  Update: {
                    "id"?: string,"received_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"juyendo_pickups": {
                  Row: {
                    "address": string,"instructions": string,"latitude": number,"longitude": number,"sender_document": string,"sender_name": string,"sender_phone": string,"warehouse_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"instructions"?: string,"latitude": number,"longitude": number,"sender_document": string,"sender_name": string,"sender_phone": string,"warehouse_id": string
                  }
                  Update: {
                    "address"?: string,"instructions"?: string,"latitude"?: number,"longitude"?: number,"sender_document"?: string,"sender_name"?: string,"sender_phone"?: string,"warehouse_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "juyendo_pickups_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: true
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"juyendo_shipments": {
                  Row: {
                    "code": string | null,"created_at": string,"external_id": string | null,"first_total_cents": number | null,"id": string,"is_test": boolean,"order_id": string,"reason": string | null,"state": string,"status": string | null,"status_at": string | null,"status_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string | null,"created_at"?: string,"external_id"?: string | null,"first_total_cents"?: number | null,"id"?: string,"is_test"?: boolean,"order_id": string,"reason"?: string | null,"state"?: string,"status"?: string | null,"status_at"?: string | null,"status_name"?: string | null
                  }
                  Update: {
                    "code"?: string | null,"created_at"?: string,"external_id"?: string | null,"first_total_cents"?: number | null,"id"?: string,"is_test"?: boolean,"order_id"?: string,"reason"?: string | null,"state"?: string,"status"?: string | null,"status_at"?: string | null,"status_name"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "juyendo_shipments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"municipalities": {
                  Row: {
                    "code": string,"name": string,"province_code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"name": string,"province_code": string
                  }
                  Update: {
                    "code"?: string,"name"?: string,"province_code"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "municipalities_province_code_fkey"
      columns: ["province_code"]
isOneToOne: false
      referencedRelation: "provinces"
      referencedColumns: ["code"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "channel": string,"created_at": string,"id": string,"order_id": string | null,"status": string,"template": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channel": string,"created_at"?: string,"id"?: string,"order_id"?: string | null,"status"?: string,"template": string
                  }
                  Update: {
                    "channel"?: string,"created_at"?: string,"id"?: string,"order_id"?: string | null,"status"?: string,"template"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_item_costs": {
                  Row: {
                    "order_item_id": string,"unit_cost_cents": number
                  }
                  ComputedFields: never
                  Insert: {
                    "order_item_id": string,"unit_cost_cents": number
                  }
                  Update: {
                    "order_item_id"?: string,"unit_cost_cents"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_item_costs_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: true
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "id": string,"itbis_cents": number,"itbis_rate": number,"line_total_cents": number,"order_id": string,"price_rule": Database["public"]['Enums']["price_rule"],"product_name": string,"quantity": number,"sku": string,"unit_price_cents": number,"variant_id": string | null,"variant_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"itbis_cents": number,"itbis_rate": number,"line_total_cents": number,"order_id": string,"price_rule": Database["public"]['Enums']["price_rule"],"product_name": string,"quantity": number,"sku": string,"unit_price_cents": number,"variant_id"?: string | null,"variant_name": string
                  }
                  Update: {
                    "id"?: string,"itbis_cents"?: number,"itbis_rate"?: number,"line_total_cents"?: number,"order_id"?: string,"price_rule"?: Database["public"]['Enums']["price_rule"],"product_name"?: string,"quantity"?: number,"sku"?: string,"unit_price_cents"?: number,"variant_id"?: string | null,"variant_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"order_recipients": {
                  Row: {
                    "document": string,"order_id": string,"postal_code": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "document": string,"order_id": string,"postal_code"?: string | null
                  }
                  Update: {
                    "document"?: string,"order_id"?: string,"postal_code"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_recipients_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_status_history": {
                  Row: {
                    "changed_by": string | null,"created_at": string,"from_status": Database["public"]['Enums']["order_status"] | null,"id": number,"note": string | null,"order_id": string,"to_status": Database["public"]['Enums']["order_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_by"?: string | null,"created_at"?: string,"from_status"?: Database["public"]['Enums']["order_status"] | null,"id"?: never,"note"?: string | null,"order_id": string,"to_status": Database["public"]['Enums']["order_status"]
                  }
                  Update: {
                    "changed_by"?: string | null,"created_at"?: string,"from_status"?: Database["public"]['Enums']["order_status"] | null,"id"?: never,"note"?: string | null,"order_id"?: string,"to_status"?: Database["public"]['Enums']["order_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_status_history_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "business_id": string | null,"carrier_quote": Json | null,"contact_name": string,"contact_phone": string,"courier_id": string | null,"created_at": string,"discount_cents": number,"eta_max_days": number | null,"eta_min_days": number | null,"fiscal_name": string | null,"fiscal_requested": string | null,"fiscal_tax_id": string | null,"guest_token_hash": string | null,"house_number": string,"id": string,"idempotency_key": string,"itbis_cents": number,"latitude": number | null,"longitude": number | null,"municipality_code": string,"needs_transfer": boolean,"number": string,"payment_due_at": string | null,"price_kind": Database["public"]['Enums']["price_kind"],"province_code": string,"reference": string,"request_hash": string | null,"sector": string,"shipping_cents": number,"shipping_method": Database["public"]['Enums']["shipping_method"],"status": Database["public"]['Enums']["order_status"],"street": string,"subtotal_cents": number,"total_cents": number,"updated_at": string,"user_id": string | null,"warehouse_id": string,"zone_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id"?: string | null,"carrier_quote"?: Json | null,"contact_name": string,"contact_phone": string,"courier_id"?: string | null,"created_at"?: string,"discount_cents"?: number,"eta_max_days"?: number | null,"eta_min_days"?: number | null,"fiscal_name"?: string | null,"fiscal_requested"?: string | null,"fiscal_tax_id"?: string | null,"guest_token_hash"?: string | null,"house_number": string,"id"?: string,"idempotency_key": string,"itbis_cents": number,"latitude"?: number | null,"longitude"?: number | null,"municipality_code": string,"needs_transfer"?: boolean,"number"?: string,"payment_due_at"?: string | null,"price_kind"?: Database["public"]['Enums']["price_kind"],"province_code": string,"reference": string,"request_hash"?: string | null,"sector": string,"shipping_cents": number,"shipping_method": Database["public"]['Enums']["shipping_method"],"status": Database["public"]['Enums']["order_status"],"street": string,"subtotal_cents": number,"total_cents": number,"updated_at"?: string,"user_id"?: string | null,"warehouse_id": string,"zone_id"?: string | null
                  }
                  Update: {
                    "business_id"?: string | null,"carrier_quote"?: Json | null,"contact_name"?: string,"contact_phone"?: string,"courier_id"?: string | null,"created_at"?: string,"discount_cents"?: number,"eta_max_days"?: number | null,"eta_min_days"?: number | null,"fiscal_name"?: string | null,"fiscal_requested"?: string | null,"fiscal_tax_id"?: string | null,"guest_token_hash"?: string | null,"house_number"?: string,"id"?: string,"idempotency_key"?: string,"itbis_cents"?: number,"latitude"?: number | null,"longitude"?: number | null,"municipality_code"?: string,"needs_transfer"?: boolean,"number"?: string,"payment_due_at"?: string | null,"price_kind"?: Database["public"]['Enums']["price_kind"],"province_code"?: string,"reference"?: string,"request_hash"?: string | null,"sector"?: string,"shipping_cents"?: number,"shipping_method"?: Database["public"]['Enums']["shipping_method"],"status"?: Database["public"]['Enums']["order_status"],"street"?: string,"subtotal_cents"?: number,"total_cents"?: number,"updated_at"?: string,"user_id"?: string | null,"warehouse_id"?: string,"zone_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_courier_id_fkey"
      columns: ["courier_id"]
isOneToOne: false
      referencedRelation: "staff_members"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "orders_municipality_code_fkey"
      columns: ["municipality_code"]
isOneToOne: false
      referencedRelation: "municipalities"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "orders_province_code_fkey"
      columns: ["province_code"]
isOneToOne: false
      referencedRelation: "provinces"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "orders_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_zone_id_fkey"
      columns: ["zone_id"]
isOneToOne: false
      referencedRelation: "shipping_zones"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_fees": {
                  Row: {
                    "fee_cents": number,"payment_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "fee_cents": number,"payment_id": string
                  }
                  Update: {
                    "fee_cents"?: number,"payment_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_fees_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: true
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_methods": {
                  Row: {
                    "code": string,"description": string,"is_active": boolean,"is_configured": boolean,"max_amount_cents": number | null,"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"description"?: string,"is_active"?: boolean,"is_configured"?: boolean,"max_amount_cents"?: number | null,"name": string,"sort_order"?: number
                  }
                  Update: {
                    "code"?: string,"description"?: string,"is_active"?: boolean,"is_configured"?: boolean,"max_amount_cents"?: number | null,"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"payment_proofs": {
                  Row: {
                    "created_at": string,"id": string,"payment_id": string,"rejection_reason": string | null,"status": Database["public"]['Enums']["proof_status"],"storage_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"payment_id": string,"rejection_reason"?: string | null,"status"?: Database["public"]['Enums']["proof_status"],"storage_path": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"payment_id"?: string,"rejection_reason"?: string | null,"status"?: Database["public"]['Enums']["proof_status"],"storage_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_proofs_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_cents": number,"approved_at": string | null,"approved_by": string | null,"created_at": string,"id": string,"method_code": string,"order_id": string,"provider_reference": string | null,"status": Database["public"]['Enums']["payment_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"id"?: string,"method_code": string,"order_id": string,"provider_reference"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"updated_at"?: string
                  }
                  Update: {
                    "amount_cents"?: number,"approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"id"?: string,"method_code"?: string,"order_id"?: string,"provider_reference"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_method_code_fkey"
      columns: ["method_code"]
isOneToOne: false
      referencedRelation: "payment_methods"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"price_tiers": {
                  Row: {
                    "id": string,"max_quantity": number | null,"min_quantity": number,"price_cents": number,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"max_quantity"?: number | null,"min_quantity": number,"price_cents": number,"variant_id": string
                  }
                  Update: {
                    "id"?: string,"max_quantity"?: number | null,"min_quantity"?: number,"price_cents"?: number,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "price_tiers_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"product_images": {
                  Row: {
                    "alt": string,"id": string,"product_id": string,"sort_order": number,"storage_path": string,"variant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alt"?: string,"id"?: string,"product_id": string,"sort_order"?: number,"storage_path": string,"variant_id"?: string | null
                  }
                  Update: {
                    "alt"?: string,"id"?: string,"product_id"?: string,"sort_order"?: number,"storage_path"?: string,"variant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_images_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_images_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"product_variants": {
                  Row: {
                    "attributes": NonNullable<Json>,"barcode": string | null,"created_at": string,"height_cm": number | null,"id": string,"is_active": boolean,"length_cm": number | null,"name": string,"offer_cents": number | null,"offer_ends_at": string | null,"offer_starts_at": string | null,"price_cents": number,"product_id": string,"sku": string,"sort_order": number,"updated_at": string,"weight_grams": number,"width_cm": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attributes"?: NonNullable<Json>,"barcode"?: string | null,"created_at"?: string,"height_cm"?: number | null,"id"?: string,"is_active"?: boolean,"length_cm"?: number | null,"name"?: string,"offer_cents"?: number | null,"offer_ends_at"?: string | null,"offer_starts_at"?: string | null,"price_cents": number,"product_id": string,"sku": string,"sort_order"?: number,"updated_at"?: string,"weight_grams"?: number,"width_cm"?: number | null
                  }
                  Update: {
                    "attributes"?: NonNullable<Json>,"barcode"?: string | null,"created_at"?: string,"height_cm"?: number | null,"id"?: string,"is_active"?: boolean,"length_cm"?: number | null,"name"?: string,"offer_cents"?: number | null,"offer_ends_at"?: string | null,"offer_starts_at"?: string | null,"price_cents"?: number,"product_id"?: string,"sku"?: string,"sort_order"?: number,"updated_at"?: string,"weight_grams"?: number,"width_cm"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "brand_id": string | null,"category_id": string,"created_at": string,"description": string,"id": string,"is_active": boolean,"is_example": boolean,"is_featured": boolean,"itbis_rate": number,"name": string,"search_text": string,"seller_id": string,"slug": string,"type": Database["public"]['Enums']["product_type"],"updated_at": string,"warranty": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id"?: string | null,"category_id": string,"created_at"?: string,"description"?: string,"id"?: string,"is_active"?: boolean,"is_example"?: boolean,"is_featured"?: boolean,"itbis_rate"?: number,"name": string,"search_text"?: string,"seller_id": string,"slug": string,"type"?: Database["public"]['Enums']["product_type"],"updated_at"?: string,"warranty"?: string
                  }
                  Update: {
                    "brand_id"?: string | null,"category_id"?: string,"created_at"?: string,"description"?: string,"id"?: string,"is_active"?: boolean,"is_example"?: boolean,"is_featured"?: boolean,"itbis_rate"?: number,"name"?: string,"search_text"?: string,"seller_id"?: string,"slug"?: string,"type"?: Database["public"]['Enums']["product_type"],"updated_at"?: string,"warranty"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_seller_id_fkey"
      columns: ["seller_id"]
isOneToOne: false
      referencedRelation: "sellers"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "cod_blocked": boolean,"created_at": string,"full_name": string,"id": string,"phone": string | null,"rejected_deliveries": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cod_blocked"?: boolean,"created_at"?: string,"full_name"?: string,"id": string,"phone"?: string | null,"rejected_deliveries"?: number,"updated_at"?: string
                  }
                  Update: {
                    "cod_blocked"?: boolean,"created_at"?: string,"full_name"?: string,"id"?: string,"phone"?: string | null,"rejected_deliveries"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"provinces": {
                  Row: {
                    "code": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"name": string
                  }
                  Update: {
                    "code"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rate_limits": {
                  Row: {
                    "action": string,"attempts": number,"key_hash": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"attempts"?: number,"key_hash": string,"window_start"?: string
                  }
                  Update: {
                    "action"?: string,"attempts"?: number,"key_hash"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"returns": {
                  Row: {
                    "created_at": string,"id": string,"order_id": string,"order_item_id": string,"quantity": number,"reason": string,"restocked_at": string | null,"restocked_by": string | null,"status": Database["public"]['Enums']["return_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"order_id": string,"order_item_id": string,"quantity": number,"reason": string,"restocked_at"?: string | null,"restocked_by"?: string | null,"status"?: Database["public"]['Enums']["return_status"]
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"order_id"?: string,"order_item_id"?: string,"quantity"?: number,"reason"?: string,"restocked_at"?: string | null,"restocked_by"?: string | null,"status"?: Database["public"]['Enums']["return_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "returns_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "returns_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    }
                  ]
                },"sellers": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"shipment_costs": {
                  Row: {
                    "cost_cents": number,"shipment_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_cents": number,"shipment_id": string
                  }
                  Update: {
                    "cost_cents"?: number,"shipment_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shipment_costs_shipment_id_fkey"
      columns: ["shipment_id"]
isOneToOne: true
      referencedRelation: "shipments"
      referencedColumns: ["id"]
    }
                  ]
                },"shipments": {
                  Row: {
                    "carrier_name": string | null,"created_at": string,"customer_rejected": boolean,"failure_reason": string | null,"id": string,"last_latitude": number | null,"last_location_at": string | null,"last_longitude": number | null,"order_id": string,"proof_path": string | null,"received_by": string | null,"tracking_number": string | null,"tracking_url": string | null,"updated_at": string,"was_rejected": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "carrier_name"?: string | null,"created_at"?: string,"customer_rejected"?: boolean,"failure_reason"?: string | null,"id"?: string,"last_latitude"?: number | null,"last_location_at"?: string | null,"last_longitude"?: number | null,"order_id": string,"proof_path"?: string | null,"received_by"?: string | null,"tracking_number"?: string | null,"tracking_url"?: string | null,"updated_at"?: string,"was_rejected"?: boolean
                  }
                  Update: {
                    "carrier_name"?: string | null,"created_at"?: string,"customer_rejected"?: boolean,"failure_reason"?: string | null,"id"?: string,"last_latitude"?: number | null,"last_location_at"?: string | null,"last_longitude"?: number | null,"order_id"?: string,"proof_path"?: string | null,"received_by"?: string | null,"tracking_number"?: string | null,"tracking_url"?: string | null,"updated_at"?: string,"was_rejected"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "shipments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"shipping_zone_areas": {
                  Row: {
                    "id": string,"municipality_code": string,"sector": string | null,"zone_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"municipality_code": string,"sector"?: string | null,"zone_id": string
                  }
                  Update: {
                    "id"?: string,"municipality_code"?: string,"sector"?: string | null,"zone_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shipping_zone_areas_municipality_code_fkey"
      columns: ["municipality_code"]
isOneToOne: false
      referencedRelation: "municipalities"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "shipping_zone_areas_zone_id_fkey"
      columns: ["zone_id"]
isOneToOne: false
      referencedRelation: "shipping_zones"
      referencedColumns: ["id"]
    }
                  ]
                },"shipping_zones": {
                  Row: {
                    "allows_cod": boolean,"cost_cents": number,"extra_kg_cents": number,"free_from_cents": number | null,"id": string,"included_weight_grams": number | null,"is_active": boolean,"is_example": boolean,"max_days": number,"method": Database["public"]['Enums']["shipping_method"],"min_days": number,"name": string,"preferred_warehouse_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "allows_cod"?: boolean,"cost_cents": number,"extra_kg_cents"?: number,"free_from_cents"?: number | null,"id"?: string,"included_weight_grams"?: number | null,"is_active"?: boolean,"is_example"?: boolean,"max_days": number,"method": Database["public"]['Enums']["shipping_method"],"min_days": number,"name": string,"preferred_warehouse_id"?: string | null
                  }
                  Update: {
                    "allows_cod"?: boolean,"cost_cents"?: number,"extra_kg_cents"?: number,"free_from_cents"?: number | null,"id"?: string,"included_weight_grams"?: number | null,"is_active"?: boolean,"is_example"?: boolean,"max_days"?: number,"method"?: Database["public"]['Enums']["shipping_method"],"min_days"?: number,"name"?: string,"preferred_warehouse_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "shipping_zones_preferred_warehouse_id_fkey"
      columns: ["preferred_warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_members": {
                  Row: {
                    "created_at": string,"is_active": boolean,"role": Database["public"]['Enums']["staff_role"],"user_id": string,"warehouse_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"is_active"?: boolean,"role": Database["public"]['Enums']["staff_role"],"user_id": string,"warehouse_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"is_active"?: boolean,"role"?: Database["public"]['Enums']["staff_role"],"user_id"?: string,"warehouse_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_members_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_reservations": {
                  Row: {
                    "created_at": string,"expires_at": string | null,"id": string,"order_id": string,"order_item_id": string,"quantity": number,"status": Database["public"]['Enums']["reservation_status"],"variant_id": string,"warehouse_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at"?: string | null,"id"?: string,"order_id": string,"order_item_id": string,"quantity": number,"status"?: Database["public"]['Enums']["reservation_status"],"variant_id": string,"warehouse_id": string
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string | null,"id"?: string,"order_id"?: string,"order_item_id"?: string,"quantity"?: number,"status"?: Database["public"]['Enums']["reservation_status"],"variant_id"?: string,"warehouse_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_reservations_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_reservations_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_reservations_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_reservations_warehouse_id_fkey"
      columns: ["warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_transfer_items": {
                  Row: {
                    "quantity": number,"transfer_id": string,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "quantity": number,"transfer_id": string,"variant_id": string
                  }
                  Update: {
                    "quantity"?: number,"transfer_id"?: string,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_transfer_items_transfer_id_fkey"
      columns: ["transfer_id"]
isOneToOne: false
      referencedRelation: "stock_transfers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfer_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_transfers": {
                  Row: {
                    "created_at": string,"created_by": string | null,"from_warehouse_id": string,"id": string,"order_id": string | null,"received_at": string | null,"status": Database["public"]['Enums']["transfer_status"],"to_warehouse_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"from_warehouse_id": string,"id"?: string,"order_id"?: string | null,"received_at"?: string | null,"status"?: Database["public"]['Enums']["transfer_status"],"to_warehouse_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"from_warehouse_id"?: string,"id"?: string,"order_id"?: string | null,"received_at"?: string | null,"status"?: Database["public"]['Enums']["transfer_status"],"to_warehouse_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_transfers_from_warehouse_id_fkey"
      columns: ["from_warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_to_warehouse_id_fkey"
      columns: ["to_warehouse_id"]
isOneToOne: false
      referencedRelation: "warehouses"
      referencedColumns: ["id"]
    }
                  ]
                },"store_settings": {
                  Row: {
                    "is_example": boolean,"is_public": boolean,"key": string,"label": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "is_example"?: boolean,"is_public"?: boolean,"key": string,"label": string,"updated_at"?: string,"value": NonNullable<Json>
                  }
                  Update: {
                    "is_example"?: boolean,"is_public"?: boolean,"key"?: string,"label"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"variant_costs": {
                  Row: {
                    "cost_cents": number,"updated_at": string,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_cents": number,"updated_at"?: string,"variant_id": string
                  }
                  Update: {
                    "cost_cents"?: number,"updated_at"?: string,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "variant_costs_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: true
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"warehouses": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"is_primary": boolean,"name": string,"province_code": string,"seller_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"is_primary"?: boolean,"name": string,"province_code": string,"seller_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"is_primary"?: boolean,"name"?: string,"province_code"?: string,"seller_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "warehouses_province_code_fkey"
      columns: ["province_code"]
isOneToOne: false
      referencedRelation: "provinces"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "warehouses_seller_id_fkey"
      columns: ["seller_id"]
isOneToOne: false
      referencedRelation: "sellers"
      referencedColumns: ["id"]
    }
                  ]
                },"wholesale_rules": {
                  Row: {
                    "min_quantity": number,"product_id": string,"sale_unit": Database["public"]['Enums']["sale_unit"],"units_per_box": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "min_quantity"?: number,"product_id": string,"sale_unit"?: Database["public"]['Enums']["sale_unit"],"units_per_box"?: number | null
                  }
                  Update: {
                    "min_quantity"?: number,"product_id"?: string,"sale_unit"?: Database["public"]['Enums']["sale_unit"],"units_per_box"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "wholesale_rules_product_id_fkey"
      columns: ["product_id"]
isOneToOne: true
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "adjust_stock":
{ Args: { "p_quantity": number,"p_reason"?: string,"p_type": Database["public"]['Enums']["movement_type"],"p_variant": string,"p_warehouse": string }; Returns: undefined
                           },
"advance_transfer":
{ Args: { "p_status": Database["public"]['Enums']["transfer_status"],"p_transfer": string }; Returns: undefined
                           },
"assign_courier":
{ Args: { "p_courier": string,"p_order": string }; Returns: undefined
                           },
"borrar_ejemplos":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"buscar_productos":
{ Args: { "p_categoria"?: string,"p_desde"?: number,"p_disponibles"?: boolean,"p_limite"?: number,"p_marcas"?: (string)[],"p_max"?: number,"p_min"?: number,"p_orden"?: string,"p_solo"?: string,"p_texto"?: string }; Returns: Database["public"]['CompositeTypes']["tarjeta_producto"][]
                          SetofOptions: {
        from: "*"
        to: "tarjeta_producto"
        isOneToOne: false
        isSetofReturn: true
      } },
"cancel_order":
{ Args: { "p_order": string,"p_user"?: string }; Returns: undefined
                           },
"change_warehouse":
{ Args: { "p_order": string,"p_warehouse": string }; Returns: undefined
                           },
"checkout_quote":
{ Args: { "p_carrier"?: Json,"p_coupon"?: string,"p_items": Json,"p_municipality"?: string,"p_phone"?: string,"p_sector"?: string,"p_user"?: string }; Returns: Json
                           },
"create_order":
{ Args: { "p": Json }; Returns: Json
                           },
"create_return":
{ Args: { "p_item": string,"p_quantity": number,"p_reason": string }; Returns: undefined
                           },
"create_transfer":
{ Args: { "p_from": string,"p_items": Json,"p_to": string }; Returns: string
                           },
"deliver_order":
{ Args: { "p_order": string,"p_photo"?: string,"p_received_by": string }; Returns: undefined
                           },
"expire_unpaid_orders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"fail_delivery":
{ Args: { "p_order": string,"p_reason": string,"p_rejected"?: boolean }; Returns: undefined
                           },
"find_user_by_email":
{ Args: { "p_email": string }; Returns: string
                           },
"hit_rate_limit":
{ Args: { "p_action": string,"p_key_hash": string,"p_max": number,"p_window_seconds": number }; Returns: boolean
                           },
"inventory_search":
{ Args: { "p_limit"?: number,"p_low"?: boolean,"p_offset"?: number,"p_text"?: string }; Returns: {
              "barcode": string,"is_example": boolean,"levels": Json,"product": string,"sku": string,"total": number,"variant": string,"variant_id": string
            }[]
                           },
"juyendo_begin":
{ Args: { "p_order": string }; Returns: string
                           },
"juyendo_discard":
{ Args: { "p_id": string }; Returns: undefined
                           },
"juyendo_sync":
{ Args: { "p_envio": Json,"p_event"?: string,"p_id"?: string,"p_reason"?: string }; Returns: boolean
                           },
"mark_refunded":
{ Args: { "p_payment": string }; Returns: undefined
                           },
"panel_summary":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"precios_mayor_desde":
{ Args: { "p_productos": (string)[] }; Returns: {
              "desde_cents": number,"product_id": string
            }[]
                           },
"quote_cart":
{ Args: { "p_items": Json }; Returns: Json
                           },
"review_business":
{ Args: { "p_business": string,"p_note"?: string,"p_status": Database["public"]['Enums']["business_status"] }; Returns: undefined
                           },
"review_payment":
{ Args: { "p_approve": boolean,"p_note"?: string,"p_payment": string }; Returns: undefined
                           },
"review_return":
{ Args: { "p_return": string,"p_status": Database["public"]['Enums']["return_status"],"p_warehouse"?: string }; Returns: undefined
                           },
"sales_dashboard":
{ Args: { "p_from": string,"p_prev_from": string,"p_prev_to": string,"p_to": string }; Returns: Json
                           },
"sales_report":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"save_payment_fee":
{ Args: { "p_fee_cents"?: number,"p_payment": string }; Returns: undefined
                           },
"save_product":
{ Args: { "p": Json }; Returns: string
                           },
"save_shipment":
{ Args: { "p_carrier": string,"p_cost_cents"?: number,"p_number": string,"p_order": string,"p_url": string }; Returns: undefined
                           },
"save_zone":
{ Args: { "p": Json }; Returns: string
                           },
"set_cod_blocked":
{ Args: { "p_blocked": boolean,"p_phone"?: string,"p_user"?: string }; Returns: undefined
                           },
"set_min_stock":
{ Args: { "p_min": number,"p_variant": string,"p_warehouse": string }; Returns: undefined
                           },
"set_order_status":
{ Args: { "p_note"?: string,"p_order": string,"p_status": Database["public"]['Enums']["order_status"] }; Returns: undefined
                           },
"submit_payment_proof":
{ Args: { "p_order": string,"p_path": string,"p_user"?: string }; Returns: undefined
                           },
"tarjetas_por_id":
{ Args: { "p_ids": (string)[] }; Returns: Database["public"]['CompositeTypes']["tarjeta_producto"][]
                          SetofOptions: {
        from: "*"
        to: "tarjeta_producto"
        isOneToOne: false
        isSetofReturn: true
      } },
"variantes_publicas":
{ Args: { "p_product": string }; Returns: Database["public"]['CompositeTypes']["variante_publica"][]
                          SetofOptions: {
        from: "*"
        to: "variante_publica"
        isOneToOne: false
        isSetofReturn: true
      } }
          }
          Enums: {
            "business_status": "pendiente"|"aprobado"|"rechazado"|"suspendido","coupon_type": "porcentaje"|"monto"|"envio_gratis","fiscal_status": "no_emitido"|"en_proceso"|"emitido"|"error","movement_type": "entrada"|"ajuste"|"traslado"|"despacho"|"devolucion","order_status": "pago_pendiente"|"recibido"|"confirmado"|"preparando"|"despachado"|"en_camino"|"intento_fallido"|"entregado"|"cancelado"|"devuelto","payment_status": "pendiente"|"en_revision"|"aprobado"|"rechazado"|"reembolsado","price_kind": "detalle"|"mayor","price_rule": "detalle"|"oferta"|"escala"|"especial","product_type": "simple"|"combo","proof_status": "en_revision"|"aprobado"|"rechazado","reservation_status": "activa"|"consumida"|"liberada","return_status": "solicitada"|"recibida"|"apta"|"no_apta"|"rechazada","sale_unit": "unidad"|"caja","shipping_method": "motorista"|"moto_app"|"paqueteria"|"juyendo","staff_role": "admin"|"almacen"|"repartidor","transfer_status": "pendiente"|"en_transito"|"recibido"|"cancelado"
          }
          CompositeTypes: {
            "tarjeta_producto": {
                        "id": string | null,"slug": string | null,"name": string | null,"brand": string | null,"category": string | null,"image_path": string | null,"image_alt": string | null,"retail_cents": number | null,"price_cents": number | null,"varios_precios": boolean | null,"stock": string | null,"es_nuevo": boolean | null,"is_example": boolean | null,"total": number | null
                      },"variante_publica": {
                        "id": string | null,"name": string | null,"sku": string | null,"price_cents": number | null,"retail_cents": number | null,"stock": string | null
                      }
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
  "public": {
          Enums: {
            "business_status": ["pendiente", "aprobado", "rechazado", "suspendido"],"coupon_type": ["porcentaje", "monto", "envio_gratis"],"fiscal_status": ["no_emitido", "en_proceso", "emitido", "error"],"movement_type": ["entrada", "ajuste", "traslado", "despacho", "devolucion"],"order_status": ["pago_pendiente", "recibido", "confirmado", "preparando", "despachado", "en_camino", "intento_fallido", "entregado", "cancelado", "devuelto"],"payment_status": ["pendiente", "en_revision", "aprobado", "rechazado", "reembolsado"],"price_kind": ["detalle", "mayor"],"price_rule": ["detalle", "oferta", "escala", "especial"],"product_type": ["simple", "combo"],"proof_status": ["en_revision", "aprobado", "rechazado"],"reservation_status": ["activa", "consumida", "liberada"],"return_status": ["solicitada", "recibida", "apta", "no_apta", "rechazada"],"sale_unit": ["unidad", "caja"],"shipping_method": ["motorista", "moto_app", "paqueteria", "juyendo"],"staff_role": ["admin", "almacen", "repartidor"],"transfer_status": ["pendiente", "en_transito", "recibido", "cancelado"]
          }
        }
} as const
