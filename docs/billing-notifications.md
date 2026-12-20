Account notification and billing storage

No page structure or styles were changed. Go account endpoints persist notification delivery addresses, eight alert toggles, digest cadence, quiet-hours preference and IANA timezone in pollybase_notification_settings. Notification switches and schedules save after a short debounce; address Save confirms successful persistence. These preferences do not introduce a delivery worker or provider event stream.

pollybase_billing_profiles stores receipt details. pollybase_subscriptions stores the authoritative plan, status, price, quotas and usage counters; a new account defaults to Developer and cannot grant itself a paid subscription through a browser request. Existing active topology usage is counted from owned clusters. Database and seat counters are stored in the subscription record for the connection/team services to maintain.

pollybase_payment_methods stores only trusted provider references and display labels. pollybase_invoices stores provider-issued invoice metadata. Neither has a browser endpoint that can fabricate authorization or a paid invoice. A future payment-provider integration must validate signed webhook events and reconcile subscriptions, methods and invoices.

Until a provider is configured, Add payment method saves only the typed business/address/tax setup in pollybase_payment_setups with pending_provider status and returns an explicit 409 explaining that no payment method was added. Card numbers, CVC, and wallet credentials are omitted from the browser request and from the typed persistence model. Raw payment fields are cleared after submission. Tax and address data are private account records; production database backups and storage should use the platform encryption and retention controls.

All six tables reference the owning user with ON DELETE CASCADE. Session-only account endpoints derive ownership from authentication; bearer tokens are denied these new routes by default. Validation, isolation, persistence and raw credential exclusion are covered by the isolated Go account tests.
