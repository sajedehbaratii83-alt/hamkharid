/** Client-safe state returned by the interest server actions. */
export interface InterestState {
  ok?: boolean;
  message?: string;
  error?: string;
}

export const initialInterestState: InterestState = {};
