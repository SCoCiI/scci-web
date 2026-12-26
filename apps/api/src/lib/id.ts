import { v7 } from "uuid";

/** New primary key: UUID v7, time-ordered (ADR-0004 §9). */
export const newId = (): string => v7();
