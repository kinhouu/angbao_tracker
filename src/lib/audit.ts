import { supabase } from './supabase'

export type AuditAction =
  | 'LOGOUT' | 'ADD_ANGBAO' | 'UPDATE_STATUS' | 'DELETE_ANGBAO' | 'ADD_RECEIVED'
  | 'UPDATE_INVENTORY' | 'CREATE_CATEGORY' | 'CREATE_BENEFICIARY' | 'ARCHIVE'
  | 'EXPORT_JSON' | 'IMPORT_JSON'

export async function logAction(action: AuditAction, details: string) {
  try {
    const { data } = await supabase.auth.getSession()
    const uid = data.session?.user.id
    if (!uid) return
    await supabase.from('audit_logs').insert({
      user_id: uid,
      action_type: action,
      details,
      browser: navigator.userAgent.slice(0, 300),
      device: (navigator as any).userAgentData?.platform ?? navigator.platform,
      screen_dimensions: `${window.screen.width}x${window.screen.height}`,
      is_suspicious: false,
    })
  } catch {
    /* audit logging must never break the UI */
  }
}
