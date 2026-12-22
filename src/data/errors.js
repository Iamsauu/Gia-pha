// Someone else changed the same people first.
export class ConflictError extends Error {}

// The password is right, but the account is not in the list of admins.
export class NotAdminError extends Error {}
