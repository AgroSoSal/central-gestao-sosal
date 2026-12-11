# Necessidade de Compras Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Fazer a carteira operacional responder filial, produto, motivo e ação.
**Architecture:** Manter cálculo e tabela existentes, adicionar apresentação por prioridade, filtros em primeiro plano e resumo móvel.
**Tech Stack:** Next.js, React, Tailwind, Vitest e Playwright.
**Spec:** docs/superpowers/specs/2026-12-11-necessidade-compras-ux.md

## Global Constraints
Sem mudança de menu, regra, banco ou fluxo de aprovação. Projetar e verificar o Master.

## Review Focus
Indisponibilidade não é zero; pedido existente não significa novo pedido; filial sem detalhe não pode ser inventada; perfil não obtém links financeiros; seleção de fornecedor mantém comportamento.

- [ ] Testar motivos, ações, estados de indisponibilidade e renderização por perfil.
- [ ] Reordenar filtros e priorização e adicionar o resumo móvel.
- [ ] Verificar expansão e pesquisa em tela estreita e larga, typecheck e build.
