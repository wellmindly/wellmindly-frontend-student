/**
 * Framer Motion feature bundle, loaded on demand by <LazyMotion> in App.tsx so
 * the animation engine stays out of the entry chunk.
 *
 * domMax (not domAnimation) because the app uses `layout` / `layoutId`
 * (nav indicators, SegmentedControl, Toast, Progress, TalkNoteBoard) and
 * `drag` (Sheet).
 */
export { domMax as default } from "framer-motion";
