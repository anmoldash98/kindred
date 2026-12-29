export interface PartialDate {
  month: number;
  day: number;
  year?: number;
}

export interface ContactImportantDate {
  id: string;
  label?: string;
  date: PartialDate;
}

export interface ContactPerson {
  contactId: string;
  displayName: string;
  givenName?: string;
  familyName?: string;
  thumbnailUri?: string;
  phoneNumbers?: string[];
  birthday?: PartialDate;
  importantDates: ContactImportantDate[];
}

export interface SourceContactDate {
  id?: string;
  label?: string | null;
  date?: { month: number; day: number; year?: number } | null;
}

export interface SourceContact {
  id: string;
  fullName?: string | null;
  givenName?: string | null;
  familyName?: string | null;
  thumbnail?: string | null;
  phoneNumbers?: { number?: string | null }[] | null;
  birthday?: { month: number; day: number; year?: number } | null;
  dates?: SourceContactDate[] | null;
}
