// Someone else changed the same people first. `latest` is the person as saved
// now, or null when they were deleted.
export class ConflictError extends Error {
  constructor(latest = null) {
    super("The person was changed elsewhere.");
    this.latest = latest;
  }
}

// The password is right, but the account is not in the list of admins.
export class NotAdminError extends Error {}
