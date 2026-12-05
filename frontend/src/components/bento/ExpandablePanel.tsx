import React from 'react';
import { Accordion, type AccordionProps } from '../motion/Accordion';

export type ExpandablePanelProps = AccordionProps;

/**
 * Collapsible Modular Panel for technical details, 7-Factor Binding, and JSON payloads.
 * Delegates directly to the shared zero-CLS Accordion primitive (180ms transition).
 */
export const ExpandablePanel: React.FC<ExpandablePanelProps> = (props) => (
  <Accordion {...props} />
);
