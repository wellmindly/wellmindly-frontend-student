export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'STUDENT' | 'ADMIN' | 'UNIVERSITY';
  universityId: string | null;
  universityDomain: string | null;
  universityVerified: boolean;
  /** IANA zone name when the API sends one; "UTC" is the server default, not a choice. */
  timezone?: string;
}

