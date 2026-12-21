# ClearCloud Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Owner Isolation (Zero PII Leaks):** `/users/{userId}` and all subcollections (`/workspaces/{workspaceId}`, `/awsConnections/{connectionId}`) are readable and writable ONLY by the verified authenticated user whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **Master Gate Parent Existence:** A workspace or AWS IAM Role connection under `/users/{userId}/...` can only be created or updated if the parent `/users/{userId}` document exists and its `uid == request.auth.uid`.
3. **Immutable Ownership & Timestamps:** `uid`, `ownerId`, and `createdAt` can never change after creation; `createdAt` and `updatedAt` must strictly equal `request.time`.
4. **No Shadow Fields / Privilege Escalation:** Client writes cannot inject undocumented keys (such as `planTier`, `isAdmin`, `role`, or `isPro`) into user profiles, workspaces, or AWS connections.
5. **Bounded Collections & Validated AWS ARNs:** `blocks` is capped at 40 entries, `wires` at 80 entries, all string fields have explicit `.size()` caps, and `roleArn` must match `^arn:aws:iam::[0-9]{12}:role/[a-zA-Z0-9_+=,.@-]{1,64}$`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/user-a`.
2. **Cross-user PII read** (`user-b` calling `get` on `/users/user-a`).
3. **Unverified email write** (`email_verified: false` creating `/users/user-a`).
4. **Identity spoofing on create** (`user-a` creating `/users/user-a/workspaces/dev-sandbox` with `ownerId: "user-b"`).
5. **Shadow field privilege escalation** (`user-a` creating `/users/user-a` with extra field `isAdmin: true` or `planTier: "team"`).
6. **Client-forged timestamp** (`createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()`).
7. **Immortal field tampering** (`user-a` updating `createdAt` or `ownerId` on an existing workspace).
8. **ID poisoning attack** (creating a document at `/users/user-a/workspaces/invalid$id!with/junk`).
9. **Denial-of-wallet array flood** (creating a workspace with 45 blocks, exceeding `blocks.size() <= 40`).
10. **Invalid IAM Role ARN injection** (creating an `awsConnections` doc with `roleArn: "javascript:alert(1)"` or non-IAM ARN).
11. **Orphaned subcollection write** (creating `/users/user-a/workspaces/dev-sandbox` before `/users/user-a` exists).
12. **Blanket collection read** (`user-b` attempting `list` on `/users/user-a/workspaces`).
