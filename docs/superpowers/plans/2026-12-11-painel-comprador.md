# Painel do Comprador Implementation Plan

> For agentic workers: use test-driven-development and verification-before-completion.

Goal: operacionalizar cinco filas existentes sem mudar fórmulas nem acesso.
Architecture: componentes de servidor sob a sessão atual, suspense independente, projeções não financeiras.
Stack: Next.js, Supabase existente e Vitest/Playwright.
Spec: docs/superpowers/specs/2026-12-11-painel-comprador.md

1. Testar escopo por filial, contagem limitada, indisponibilidade e seleção de riscos.
2. Adicionar painel de estoque/transferências, follow-up e revisões, com links dos recortes.
3. Verificar Master e comprador, links operacionais e estado de carregamento/erro. Não aplicar migração.
