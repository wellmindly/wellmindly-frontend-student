/**
 * Framer Motion feature bundle for <LazyMotion> in App.tsx.
 *
 * Loaded synchronously on purpose: many components start from a hidden `initial`
 * (opacity 0), so if the features arrived in a separate chunk that failed to load
 * (stale deploy, flaky network) the Login card, dashboard panels, sheets and
 * toasts would stay invisible. The saving still comes from `m.*` + tree-shaking.
 *
 * domMax (not domAnimation) because the app uses `layout` / `layoutId`
 * (nav indicators, SegmentedControl, Toast, Progress, TalkNoteBoard) and
 * `drag` (Sheet).
 */
export { domMax } from "framer-motion";
