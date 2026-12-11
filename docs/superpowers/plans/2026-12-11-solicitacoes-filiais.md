# Solicitações das filiais Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Solicitar produtos da própria filial e acompanhar pela fila do comprador.
**Architecture:** Página interna e ações da sessão atual; funções de escopo e tabela privada separada de pedidos.
**Tech Stack:** Next.js, Supabase/Postgres e Vitest.
**Spec:** docs/superpowers/specs/2026-12-11-solicitacoes-filiais.md

## Global Constraints
Não gerar pedido nem expor verba. Não mudar o menu ou atribuir permissões a pessoas.

## Review Focus
Usuário não autorizado, filial forjada, catálogo desconhecido, número inválido e atualização concorrente.

- [ ] Testar escopo da rota e validação do formulário antes de implementar.
- [ ] Implementar busca e formulário, tabela e estados, e atalho nos perfis existentes.
- [ ] Testar persistência e separação de papéis com identidades sintéticas no PostgreSQL isolado.
- [ ] Compilar e publicar somente o conjunto validado. Confirmar alias e permissões; não gravar teste real.
