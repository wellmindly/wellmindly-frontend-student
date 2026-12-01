/** Where a fetch is. Kept apart from the data so "failed" can never look like "empty". */
export type LoadStatus = "loading" | "ready" | "error";
