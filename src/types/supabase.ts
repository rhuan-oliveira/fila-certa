export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          username: string | null
          role: 'ADMIN' | 'OPERATOR' | 'RECEPTIONIST'
          created_at: string | null
        }
        Insert: {
          id: string
          username?: string | null
          role?: 'ADMIN' | 'OPERATOR' | 'RECEPTIONIST'
          created_at?: string | null
        }
        Update: {
          id?: string
          username?: string | null
          role?: 'ADMIN' | 'OPERATOR' | 'RECEPTIONIST'
          created_at?: string | null
        }
      }
      services: {
        Row: {
          id: string
          name: string
          active: boolean
          description: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          name: string
          active?: boolean
          description?: string | null
          created_at?: string | null
        }
        Update: {
          id?: string
          name?: string
          active?: boolean
          description?: string | null
          created_at?: string | null
        }
      }
      desks: {
        Row: {
          id: string
          name: string
          is_active: boolean
          current_operator_id: string | null
          last_called_priority_at: string | null
          last_called_normal_at: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          name: string
          is_active?: boolean
          current_operator_id?: string | null
          last_called_priority_at?: string | null
          last_called_normal_at?: string | null
          created_at?: string | null
        }
        Update: {
          id?: string
          name?: string
          is_active?: boolean
          current_operator_id?: string | null
          last_called_priority_at?: string | null
          last_called_normal_at?: string | null
          created_at?: string | null
        }
      }
      tickets: {
        Row: {
          id: string
          client_name: string
          service_id: string
          priority: boolean
          has_device: boolean
          imei: string | null
          status: 'AGUARDANDO' | 'CHAMADO' | 'ATENDIMENTO' | 'FINALIZADO' | 'AUSENTE'
          desk_id: string | null
          operator_id: string | null
          created_at: string | null
          called_at: string | null
          started_at: string | null
          finished_at: string | null
          cancelled_at: string | null
        }
        Insert: {
          id?: string
          client_name: string
          service_id: string
          priority?: boolean
          has_device?: boolean
          imei?: string | null
          status?: 'AGUARDANDO' | 'CHAMADO' | 'ATENDIMENTO' | 'FINALIZADO' | 'AUSENTE'
          desk_id?: string | null
          operator_id?: string | null
          created_at?: string | null
          called_at?: string | null
          started_at?: string | null
          finished_at?: string | null
          cancelled_at?: string | null
        }
        Update: {
          id?: string
          client_name?: string
          service_id?: string
          priority?: boolean
          has_device?: boolean
          imei?: string | null
          status?: 'AGUARDANDO' | 'CHAMADO' | 'ATENDIMENTO' | 'FINALIZADO' | 'AUSENTE'
          desk_id?: string | null
          operator_id?: string | null
          created_at?: string | null
          called_at?: string | null
          started_at?: string | null
          finished_at?: string | null
          cancelled_at?: string | null
        }
      }
      settings: {
        Row: {
          id: string
          key: string
          value: string | null
          description: string | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          key: string
          value?: string | null
          description?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          key?: string
          value?: string | null
          description?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
      }
    }
  }
}
