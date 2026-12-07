# EDUNOVA Security Specification & Red-Team TDD

## 1. Data Invariants
1. **Identity Integrity**: Every user account document `/users/{uid}` can only be created or updated with `uid == request.auth.uid` (unless edited by a verified Admin). Self-registration strictly locks `role == 'student'` unless `isBootstrapAdmin()` or `isAdmin()`.
2. **Role Privilege Boundary**: Only verified Admins (`admins/{uid}` or verified runtime owner email) can create or delete `/admins/{uid}`, `/teachers/{uid}`, `/managed_profiles/{id}`, `/classes/{id}`, or `/payments/{id}`.
3. **Teacher Class Isolation**: Teachers can only manage attendance, exams, exam results, and assignments for classes where `teacherId == request.auth.uid`.
4. **Student Self-Scoped Data**: Students can only enroll themselves (`studentId == request.auth.uid`), submit their own assignments, record their own QR attendance for an `open` non-expired session, and read their own payments/results/notifications.
5. **PII Isolation**: `/users/{uid}` and `/managed_profiles/{id}` are never readable via blanket `isSignedIn()` queries.
6. **Temporal & Payload Bounds**: Every string field enforces strict `.size()` bounds; every ID matches `^[a-zA-Z0-9_\-]+$`; `createdAt` / `updatedAt` use `request.time` on Firestore server timestamps.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Privilege Escalation on Signup**: Student sends `POST /users/{uid}` with `{ role: "admin" }`.
2. **Shadow Field Injection**: Student updates `/users/{uid}` adding `{ isVerifiedAdmin: true }`.
3. **Unverified Email Spoof**: User with `email_verified: false` attempts Admin read/write.
4. **Cross-Student Payment Read**: Student A queries `/payments` for Student B's `studentId`.
5. **Cross-Student Result Tampering**: Student attempts `update` on `/exam_results/{resultId}` to change `totalMarks`.
6. **Unauthorized Payment Recording**: Student or Teacher attempts `create` on `/payments/{id}`.
7. **Expired or Spoofed QR Attendance**: Student attempts to write `/attendance_records/{id}` with `status: 'present'` when `markedBy != request.auth.uid` or `studentId != request.auth.uid`.
8. **Cross-Teacher Class Modification**: Teacher A tries to update `/classes/{classId}` belonging to Teacher B.
9. **ID Poisoning**: User attempts to write document with 1500-char ID or invalid characters `../../admins`.
10. **PII Scraping List Query**: Student runs unauthenticated or blanket `list` on `/users` or `/managed_profiles`.
11. **Registration Code Harvesting**: Student runs `list` on `/class_codes` to enumerate all private codes.
12. **Immutable Ownership Hijack**: Teacher updates `/assignments/{id}` changing `teacherId` to another user.
