import { createContext, useContext } from "react";

/** Account actions that live in the dashboard shell but can be started from a tab (the Profile screen). */
export interface DashboardAccountActions {
  requestDeleteAccount: () => void;
}

export const DashboardAccountContext = createContext<DashboardAccountActions>({
  requestDeleteAccount: () => {},
});

export const useDashboardAccount = () => useContext(DashboardAccountContext);
