import { createContext, useContext } from "react";

/**
 * True inside a modal layer (Dialog, Sheet). A modal Radix dialog locks scrolling and pointer events outside its own
 * content (react-remove-scroll). Popovers are portalled to <body>, i.e. outside that content, so their lists would not
 * scroll with the wheel or scrollbar. Popovers read this to become modal themselves (their own scroll lock wins).
 */
export const InsideModalContext = createContext(false);

export const useInsideModal = () => useContext(InsideModalContext);
