export type AuditActionType =
    // Verifier
    | 'verifier_failed'
    | 'verifier_success'
    // Auth - Register
    | 'user_registration_initiated'
    | 'user_registration_successful'
    // Auth - Login
    | 'user_login_failed'
    | 'user_login_successful'
    // Client
    | 'client_introspect_failed'
    | 'client_introspect_success'
    | 'client_token_generate_success'
    | 'client_token_generate_failed'
    // Introspect Processor
    | 'introspect_ticket_create_failed'
    | 'introspect_ticket_create_success'
    // Player Service
    | 'player_profile_created'
    | 'player_profile_deleted'
