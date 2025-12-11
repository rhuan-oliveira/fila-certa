# FilaCerta SGF - Sistema de Gestão de Filas

Sistema web para gerenciamento de fluxo de atendimento focado em triagem, fila de espera e métricas de produtividade.

## Tecnologias

*   **Frontend:** React, Vite, TypeScript, TailwindCSS
*   **Backend:** Supabase (PostgreSQL, Auth, Realtime, Edge Functions/RPC)
*   **Validação:** Zod + React Hook Form
*   **Ícones:** Lucide React

## Configuração Inicial

### 1. Supabase Setup

1.  Crie um projeto no [Supabase](https://supabase.com).
2.  Vá até o **SQL Editor** no painel do Supabase.
3.  Copie o conteúdo do arquivo `supabase_schema.sql` (gerado na raiz deste projeto) e execute-o. Isso criará tabelas, procedures e políticas de segurança.

### 2. Variáveis de Ambiente

Crie um arquivo `.env` na raiz do projeto `filacerta-app` (se não existir) e adicione suas credenciais:

```env
VITE_SUPABASE_URL="Sua URL do Projeto Supabase"
VITE_SUPABASE_ANON_KEY="Sua Anon Key Pública"
```

### 3. Instalação e Execução

```bash
cd filacerta-app
npm install
npm run dev
```

Acesse `http://localhost:5173`.

## Primeiros Passos no Sistema

1.  **Login/Cadastro:** Na tela de login, use o botão "Cadastrar (Dev)" para criar seu primeiro usuário.
2.  **Admin:**
    *   O primeiro usuário criado terá role `OPERATOR` por padrão.
    *   Para acessar o menu Admin, vá no painel do Supabase > Tabela `profiles` e altere a coluna `role` do seu usuário para `ADMIN`.
    *   No sistema, acesse o menu **Admin**.
    *   Crie **Guichês** (ex: Mesa 01, Mesa 02).
    *   Verifique os **Tipos de Serviço**.
3.  **Fluxo:**
    *   Abra uma aba anonima em `/triage` para emitir senhas.
    *   Na aba principal, vá em `/operator`, selecione um guichê e chame as senhas.
    *   Abra outra aba em `/display` para ver o painel da TV.

## Funcionalidades

*   **Triagem:** Validação de IMEI condicional.
*   **Operador:** Algoritmo de prioridade (3 normais : 1 preferencial) executado no banco de dados.
*   **Painel:** Atualização em tempo real via WebSocket.