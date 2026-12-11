# Fila de revisão de vendas casadas Implementation Plan

> For agentic workers: Use superpowers:executing-plans and verification-before-completion.

Goal: revisão com registro e trilha, sem integração com giro/OTB.
Architecture: detector privado sobre as tabelas existentes, uma tabela privada de decisão, RPCs autenticadas e UI de Compras.
Stack: Next.js, PostgreSQL/Supabase, Vitest.
Spec: docs/superpowers/specs/2026-12-11-revisao-vendas-casadas.md

1. Testar detector e limites com dados sintéticos; validar a filial e o perfil em cada RPC.
2. Renderizar fila com filtros de filial e situação e decisão parcial, sem valores financeiros.
3. Testar tentativas inválidas, ausência de usuário/filial, leitura Master sem edição, duplicação e rejeição.
4. Executar o detector isolado, renderizar sem acesso financeiro e validar tipos e compilação. Nenhuma migração em produção sem autorização específica.
