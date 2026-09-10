# Design System Constraints

Status: canonical  
Implementation sources: `src/app/globals.css`, `src/styles/tokens/*`, `src/shared/components/*`

## 1. Preserve

- Custom Leonessa visual language; no heavy UI framework.
- CSS Modules for feature/component styling.
- shared tokens and primitives before local duplication.
- Bebas Neue for display/stat emphasis and Inter for body/control text.
- dark, sport/event identity; avoid generic SaaS/fintech styling.
- Lucide icons; no new icon library and no emoji used as interface icons.
- Framer Motion for purposeful feedback.
- safe-area and bottom-navigation spacing already defined in tokens.

## 2. One page, one purpose

Every page declares:

- primary user question;
- one primary action;
- essential read model;
- loading, empty, error, and success behavior.

Summary content links to the owning page. Use progressive disclosure, detail routes, drawers, or steps rather than very long pages and repeated oversized cards.

## 3. Shared foundations

Agents must first reuse or extend:

- layout: `ScreenLayout`, `PageContainer`, `PageHeader`, `Section`;
- UI: Button, Input, Textarea, Card, Badge, Avatar, Modal;
- feedback: loading, skeleton, empty, error, pulse;
- navigation: `AppTopNav`, `BottomNavigation`, account menu;
- common: Logo, SchoolBadge, RoleBadge, LevelBadge;
- haptics wrapper and existing motion patterns.

A component repeated in two domains is evaluated for `src/shared`; a domain-specific component remains in its feature.

## 4. Responsive constraints

- Design at 320–430 px first for consumer workspaces.
- Primary touch targets: minimum 44×44 px.
- Respect top and bottom safe areas.
- Ensure final content clears persistent bottom navigation.
- Avoid nested page scroll containers.
- Data tables in Control Center may scroll horizontally, but row identity and main action remain clear.
- Desktop Control Center targets dense scanning; consumer desktop keeps bounded readable width.

## 5. Accessibility baseline

- WCAG AA contrast for text and controls.
- semantic headings in order;
- visible keyboard focus;
- labels and error associations for all form fields;
- `aria-live` only for meaningful feedback;
- menu/dialog focus trapping and restoration;
- color never carries state alone;
- motion respects `prefers-reduced-motion`;
- reward events remain understandable without animation or haptics;
- status copy is localized text, not icon-only.

## 6. Motion and haptics

Motion explains state change:

- page/section entrance: existing 200–250 ms range;
- modal/menu: short and interruptible;
- reward event: one concise entrance/exit;
- reduced motion: near-instant opacity/state change.

Haptics are optional enhancement through the shared wrapper for selection, success, warning, and error. Never use for scrolling, loading, decorative cards, or every tap.

## 7. Economy and Fanta language

Use exact labels:

- XP: cumulative experience.
- LP: spendable Leonessa Points.
- Fanta Points: competitive score.
- Fanta Budget: market-only budget.

Never label Fanta Budget or player value as LP after the compatibility migration. Never use the same coin treatment for all four values. Role badges must distinguish ADMIN and ORGANIZER; do not label ADMIN as “Organizzatore”.

## 8. Workspace identity

The global shell stays recognizable, while workspace context is visible through a compact role/scope label in avatar menu and page headers. Do not recolor the entire app per role. Dangerous Control Center actions use explicit warnings and confirmation patterns.

## 9. States required by Definition of Done

For each data surface:

- skeleton matching final geometry;
- empty state that explains what can happen next;
- recoverable error with retry where safe;
- disabled/pending state that prevents duplicate commands;
- success confirmation without fake optimistic records;
- permission-denied and stale-context handling;
- offline/network failure copy for Capacitor.

## 10. Review checklist

- Is the primary purpose clear in five seconds?
- Is information duplicated from top navigation or another page?
- Is the main action reachable with one hand on mobile?
- Are data and statuses real?
- Are permissions reflected without relying on hidden UI?
- Does keyboard and reduced-motion behavior work?
- Does the page still feel like Leonessa with the logo hidden?
- Are new tokens/components justified and reusable?
