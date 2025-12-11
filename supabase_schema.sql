-- SQL Script para Supabase - Filacerta SGF

-- 1. ENUMS
--------------------------------------------------------------------------------
CREATE TYPE public.ticket_status AS ENUM ('AGUARDANDO', 'CHAMADO', 'ATENDIMENTO', 'FINALIZADO', 'AUSENTE');
CREATE TYPE public.user_role AS ENUM ('ADMIN', 'OPERATOR', 'RECEPTIONIST');

-- 2. TABLES
--------------------------------------------------------------------------------

-- Tabela: profiles (para usuários - operadores, recepcionistas, admins)
CREATE TABLE public.profiles (
    id UUID REFERENCES auth.users(id) NOT NULL PRIMARY KEY,
    username TEXT UNIQUE,
    role public.user_role NOT NULL DEFAULT 'OPERATOR',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT USING ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'ADMIN');
CREATE POLICY "Users can insert their own profile." ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Users can update their own profile." ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- Trigger para criar um perfil automaticamente após novo usuário ser inserido no auth.users
CREATE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, username, role)
  VALUES (NEW.id, NEW.email, 'OPERATOR'); -- Default role for new users
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();


-- Tabela: services (Tipos de Serviço)
CREATE TABLE public.services (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name VARCHAR(255) NOT NULL UNIQUE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Services are viewable by everyone." ON public.services FOR SELECT USING (TRUE);
CREATE POLICY "Admins can manage services." ON public.services FOR ALL USING (auth.role() = 'authenticated' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'ADMIN') WITH CHECK (auth.role() = 'authenticated' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'ADMIN');

-- Tabela: desks (Guichês de Atendimento)
CREATE TABLE public.desks (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name VARCHAR(255) NOT NULL UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_called_priority_at TIMESTAMP WITH TIME ZONE, -- Timestamp da última chamada prioritária
    last_called_normal_at TIMESTAMP WITH TIME ZONE, -- Timestamp da última chamada normal
    current_operator_id UUID REFERENCES public.profiles(id) UNIQUE, -- Quem está logado neste guichê
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.desks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Desks are viewable by everyone." ON public.desks FOR SELECT USING (TRUE);
CREATE POLICY "Admins can manage desks." ON public.desks FOR ALL USING (auth.role() = 'authenticated' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'ADMIN') WITH CHECK (auth.role() = 'authenticated' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'ADMIN');
-- Operators can update their own desk assignment
CREATE POLICY "Operators can update their assigned desk" ON public.desks FOR UPDATE USING (auth.uid() = current_operator_id) WITH CHECK (auth.uid() = current_operator_id);


-- Tabela: tickets (Atendimentos/Fila)
CREATE TABLE public.tickets (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    client_name VARCHAR(255) NOT NULL,
    service_id UUID REFERENCES public.services(id) NOT NULL,
    priority BOOLEAN NOT NULL DEFAULT FALSE,
    has_device BOOLEAN NOT NULL DEFAULT FALSE,
    imei VARCHAR(20), -- Nullable, validated by app logic
    status public.ticket_status NOT NULL DEFAULT 'AGUARDANDO',
    desk_id UUID REFERENCES public.desks(id), -- Guichê para o qual foi chamado
    operator_id UUID REFERENCES public.profiles(id), -- Operador que atendeu
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    called_at TIMESTAMP WITH TIME ZONE,
    started_at TIMESTAMP WITH TIME ZONE,
    finished_at TIMESTAMP WITH TIME ZONE,
    cancelled_at TIMESTAMP WITH TIME ZONE
);
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tickets are viewable by authenticated users." ON public.tickets FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Receptionists can insert tickets." ON public.tickets FOR INSERT WITH CHECK (auth.role() = 'authenticated' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('ADMIN', 'RECEPTIONIST'));
CREATE POLICY "Operators and Admins can update tickets." ON public.tickets FOR UPDATE USING (auth.role() = 'authenticated' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('ADMIN', 'OPERATOR')) WITH CHECK (auth.role() = 'authenticated' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('ADMIN', 'OPERATOR'));
-- Note: A more granular policy might be needed for operator to only update tickets assigned to their desk.
-- For now, any operator can update any ticket they "claim" by setting desk_id/operator_id.


-- Tabela: settings (Configurações Globais)
CREATE TABLE public.settings (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    key VARCHAR(255) NOT NULL UNIQUE,
    value TEXT,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Settings are viewable by authenticated users." ON public.settings FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Admins can manage settings." ON public.settings FOR ALL USING (auth.role() = 'authenticated' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'ADMIN') WITH CHECK (auth.role() = 'authenticated' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'ADMIN');

-- 3. FUNCTIONS / STORED PROCEDURES
--------------------------------------------------------------------------------

-- Função para obter o perfil do usuário logado
CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS public.user_role AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE;


-- Função para chamar o próximo ticket
CREATE OR REPLACE FUNCTION public.call_next_ticket(p_desk_id UUID)
RETURNS TABLE (
    ticket_id UUID,
    client_name VARCHAR,
    desk_name VARCHAR,
    service_name VARCHAR,
    is_priority BOOLEAN
) AS $$
DECLARE
    v_next_ticket_id UUID;
    v_desk_last_priority_at TIMESTAMP WITH TIME ZONE;
    v_desk_last_normal_at TIMESTAMP WITH TIME ZONE;
    v_priority_weight INT;
    v_normal_calls_since_priority INT;
    v_operator_id UUID;
BEGIN
    -- Get current operator ID from auth context
    v_operator_id := auth.uid();

    -- Get priority weight from settings (default to 3 if not found)
    SELECT value::int INTO v_priority_weight FROM public.settings WHERE key = 'PRIORITY_WEIGHT';
    IF v_priority_weight IS NULL THEN
        v_priority_weight := 3; -- Default: 1 preferential for every 3 normal
    END IF;

    -- Get desk's last called timestamps
    SELECT last_called_priority_at, last_called_normal_at INTO v_desk_last_priority_at, v_desk_last_normal_at
    FROM public.desks WHERE id = p_desk_id;

    -- Determine if a priority ticket should be called based on weighted logic
    v_normal_calls_since_priority := 0;
    IF v_desk_last_normal_at IS NOT NULL AND v_desk_last_priority_at IS NOT NULL THEN
        IF v_desk_last_normal_at > v_desk_last_priority_at THEN
            -- Count how many normal tickets have been called since the last priority one from this desk
            SELECT COUNT(*) INTO v_normal_calls_since_priority
            FROM public.tickets
            WHERE desk_id = p_desk_id
              AND created_at > v_desk_last_priority_at
              AND priority = FALSE;
        END IF;
    END IF;


    -- Attempt to find a priority ticket if rules allow, or a normal ticket otherwise
    -- Priority check: If no priority has been called or N normal calls since last priority
    IF v_normal_calls_since_priority >= v_priority_weight OR v_desk_last_priority_at IS NULL THEN
        -- Try to call a priority ticket
        SELECT id INTO v_next_ticket_id
        FROM public.tickets
        WHERE status = 'AGUARDANDO' AND priority = TRUE
        ORDER BY created_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1;

        IF v_next_ticket_id IS NOT NULL THEN
            UPDATE public.tickets
            SET status = 'CHAMADO', called_at = NOW(), desk_id = p_desk_id, operator_id = v_operator_id
            WHERE id = v_next_ticket_id;

            UPDATE public.desks
            SET last_called_priority_at = NOW()
            WHERE id = p_desk_id;
        END IF;
    END IF;

    -- If no priority ticket was called or rules didn't prioritize it, call a normal one
    IF v_next_ticket_id IS NULL THEN
        SELECT id INTO v_next_ticket_id
        FROM public.tickets
        WHERE status = 'AGUARDANDO' AND priority = FALSE
        ORDER BY created_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1;

        IF v_next_ticket_id IS NOT NULL THEN
            UPDATE public.tickets
            SET status = 'CHAMADO', called_at = NOW(), desk_id = p_desk_id, operator_id = v_operator_id
            WHERE id = v_next_ticket_id;

            UPDATE public.desks
            SET last_called_normal_at = NOW()
            WHERE id = p_desk_id;
        END IF;
    END IF;

    -- If no ticket was found after all attempts
    IF v_next_ticket_id IS NULL THEN
        RETURN;
    END IF;

    -- Return the called ticket's details
    RETURN QUERY
    SELECT
        t.id,
        t.client_name,
        d.name as desk_name,
        s.name as service_name,
        t.priority
    FROM
        public.tickets t
    JOIN
        public.desks d ON t.desk_id = d.id
    JOIN
        public.services s ON t.service_id = s.id
    WHERE
        t.id = v_next_ticket_id;

END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. INITIAL DATA (SEED)
--------------------------------------------------------------------------------
INSERT INTO public.services (name, active, description)
VALUES
('Restituição', TRUE, 'Serviço de restituição de valores'),
('Apreensão', TRUE, 'Serviço relacionado a apreensões'),
('Dúvidas', TRUE, 'Atendimento para dúvidas gerais'),
('Entrada Técnica', TRUE, 'Serviço para entrada de equipamentos para análise técnica')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.settings (key, value, description)
VALUES
('ENABLE_PRINTING', 'FALSE', 'Habilita ou desabilita a impressão de senhas na triagem. Valores: TRUE/FALSE'),
('PRIORITY_WEIGHT', '3', 'Define a proporção de tickets normais para cada ticket prioritário chamado. Ex: 3 = 1 prioritário a cada 3 normais.')
ON CONFLICT (key) DO NOTHING;

-- 5. REALTIME
--------------------------------------------------------------------------------
-- Enable Realtime for relevant tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.tickets;
ALTER PUBLICATION supabase_realtime ADD TABLE public.desks;
ALTER PUBLICATION supabase_realtime ADD TABLE public.services;
ALTER PUBLICATION supabase_realtime ADD TABLE public.settings;


-- Enable public access for Display Module
-- This allows the unauthenticated 'anon' role (used by the public display page) 
-- to read the necessary data.

-- 1. Settings (Required for Theme)
-- Allow public to read settings.
CREATE POLICY "Public can view settings" 
ON public.settings 
FOR SELECT 
TO anon
USING (true);

-- 2. Tickets (Required for Displaying Calls)
-- Allow public to read tickets.
-- SECURITY NOTE: To minimize data exposure, we restricts public access 
-- to only tickets created in the last 24 hours.
CREATE POLICY "Public can view recent tickets" 
ON public.tickets 
FOR SELECT 
TO anon
USING (created_at > (NOW() - INTERVAL '24 hours'));
