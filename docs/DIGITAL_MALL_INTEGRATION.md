# Digital Mall integration boundary

**Status:** Source-repository guidance. The Digital Mall integration is being developed in a separate Mall repository branch.
**Date:** 2026-12-27

## Product decision

Bots Agric OS is not a separate client-facing application in the Digital Mall product. The client receives one application: **BSTM Digital Mall**.

This repository is the agricultural source implementation and reference. Its domain model, validated workflows, SQL logic, tests, and selected UI concepts are being reused as a shortcut to build the Farm module inside Digital Mall.

The client should not need a second Farm portal, separate origin, second login, or separate product identity.

## Runtime boundary

The current source repository uses Next.js App Router, React, TypeScript, Supabase SSR cookies and its own project-oriented environment configuration. The Digital Mall application currently uses static HTML, browser ES modules, its existing Supabase JS client and its existing authenticated identity.

Therefore:
- Do not assume Next.js pages, server components, middleware or server actions can be imported directly into the Mall.
- Port reusable UI into Mall-native HTML/ES modules and existing design tokens.
- Port server actions into Mall-compatible services that call narrowly scoped database RPCs.
- Reuse the existing Mall Auth identity; Farm membership remains a separate permission authority.
- Namespace all Farm-owned database objects when adapting migrations to the existing Mall project.
- Never port this source repository's generic `public.profiles` table or auth-user profile trigger into the Mall; the Mall already owns those objects and their lifecycle.
- Enforce tenant and farm assignment boundaries in PostgreSQL RLS, RPCs and Storage policies. UI visibility is not authorization.

## Source-of-truth and change control

- This repository remains a source/reference implementation; it is not the client deployment target.
- A source-side correction is not automatically integrated into Digital Mall. The equivalent Mall change must be deliberately ported, tested and traced to its source commit.
- Mall-specific adapters, namespaced migrations and UI components belong in `Todd366/bstm-marketplace-app`.
- Preserve this repository's MIT licence and all third-party licence obligations when reusing code.
- Do not describe source-repository CI as proof of the integrated Mall module's production readiness.

## Current integration status

The Mall development branch contains a Mall-native Farm page shell, shared active-membership access service, a proposed namespaced organisation/membership/farm foundation migration, and a first livestock register migration/RPC/page. The foundation has passed isolated PostgreSQL 17 RLS tests; livestock database/browser verification is pending. Neither migration has been applied to the Mall's live database. The remaining operational workflows are not yet fully integrated.

**Integration workstream:** [Digital Mall Farm integration PR #1](https://github.com/Todd366/bstm-marketplace-app/pull/1)
