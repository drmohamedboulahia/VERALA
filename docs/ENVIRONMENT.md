# Environment Configuration

VERALA v0.1.0 does not require external secrets or Firebase configuration for its core workflow. The local rule engine and IndexedDB repository must remain functional when these future integration settings are absent.

## Reserved future Firebase variables

When a qualified future release adds a Firebase adapter, define configuration through the deployment environment rather than committed source files. The expected public Firebase configuration keys are shown below with intentionally empty values.

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

Do not commit access tokens, service-account credentials, private keys, real patient data, or production environment exports. The Firebase adapter should be introduced only after its authentication, synchronization, privacy, security, and governance requirements have been reviewed.
