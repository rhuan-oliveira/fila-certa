import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';
import type { Database } from '../types/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Megaphone, Play, CheckSquare, XCircle, RefreshCw, Users, Monitor, Ticket as TicketIcon } from 'lucide-react';

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type Desk = Database['public']['Tables']['desks']['Row'];
type Ticket = Database['public']['Tables']['tickets']['Row'] & {
  services: { name: string } | null
};

// Componente para selecionar Guichê
function DeskSelector({ onSelect }: { onSelect: (deskId: string) => void }) {
  const [desks, setDesks] = useState<Desk[]>([]);

  useEffect(() => {
    supabase.from('desks').select('*').eq('is_active', true).order('name')
      .then(({ data }) => { if (data) setDesks(data) });
  }, []);

  return (
    <div className="flex items-center justify-center min-h-[50vh]">
      <Card className="w-[450px] shadow-xl">
        <CardHeader className="text-center">
            <div className="mx-auto w-16 h-16 bg-primary/10 text-primary rounded-full flex items-center justify-center mb-4">
                <Monitor size={32} />
            </div>
            <CardTitle>Posto de Trabalho</CardTitle>
            <CardDescription>Selecione onde você está atendendo hoje.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4">
          {desks.map(desk => (
            <Button
              key={desk.id}
              variant="outline"
              className="h-24 text-lg font-semibold flex flex-col gap-2 hover:border-primary hover:bg-primary/5"
              onClick={() => onSelect(desk.id)}
            >
              <Monitor size={20} />
              {desk.name}
            </Button>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export default function OperatorModule() {
  const { user } = useAuth();
  const [selectedDeskId, setSelectedDeskId] = useState<string | null>(localStorage.getItem('sf_desk_id'));
  const [currentTicket, setCurrentTicket] = useState<Ticket | null>(null);
  const [queueStats, setQueueStats] = useState({ priority: 0, normal: 0 });
  const [loadingAction, setLoadingAction] = useState(false);
  const [deskName, setDeskName] = useState('');

  // Carregar nome do guichê
  useEffect(() => {
    if (selectedDeskId) {
      supabase.from('desks').select('name').eq('id', selectedDeskId).single()
        .then(({ data }) => { if (data) setDeskName(data.name) });
      localStorage.setItem('sf_desk_id', selectedDeskId);
    }
  }, [selectedDeskId]);

  // Carregar Ticket Atual se houver (recuperação de estado)
  useEffect(() => {
    if (!selectedDeskId || !user) return;

    const fetchCurrentTicket = async () => {
      // Busca ticket que está CHAMADO ou EM ATENDIMENTO por este operador neste guichê
      const { data } = await supabase
        .from('tickets')
        .select('*, services(name)')
        .eq('operator_id', user.id)
        .eq('desk_id', selectedDeskId)
        .in('status', ['CHAMADO', 'ATENDIMENTO'])
        .maybeSingle(); 
      
      if (data) setCurrentTicket(data as Ticket);
    };

    fetchCurrentTicket();
  }, [selectedDeskId, user]);

  // Monitorar Fila (Realtime)
  useEffect(() => {
    const fetchStats = async () => {
      const { count: priorityCount } = await supabase.from('tickets').select('*', { count: 'exact', head: true }).eq('status', 'AGUARDANDO').eq('priority', true);
      const { count: normalCount } = await supabase.from('tickets').select('*', { count: 'exact', head: true }).eq('status', 'AGUARDANDO').eq('priority', false);
      setQueueStats({ priority: priorityCount || 0, normal: normalCount || 0 });
    };

    fetchStats();

    const subscription = supabase
      .channel('public:tickets')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, () => {
        fetchStats();
      })
      .subscribe();

    return () => { supabase.removeChannel(subscription); };
  }, []);


  const handleCallNext = async () => {
    if (!selectedDeskId) return;
    setLoadingAction(true);
    try {
      const { data, error } = await supabase.rpc('call_next_ticket', { p_desk_id: selectedDeskId });
      
      if (error) throw error;
      
      if (data && data.length > 0) {
        const { data: fullTicket } = await supabase.from('tickets').select('*, services(name)').eq('id', data[0].ticket_id).single();
        setCurrentTicket(fullTicket as Ticket);
      } else {
        alert('Fila vazia!');
      }
    } catch (err) {
      console.error(err);
      alert('Erro ao chamar próximo.');
    } finally {
      setLoadingAction(false);
    }
  };

  const updateStatus = async (status: 'ATENDIMENTO' | 'FINALIZADO' | 'AUSENTE') => {
    if (!currentTicket) return;
    setLoadingAction(true);
    
    const updates: Database['public']['Tables']['tickets']['Update'] = { status };
    if (status === 'ATENDIMENTO') updates.started_at = new Date().toISOString();
    if (status === 'FINALIZADO') updates.finished_at = new Date().toISOString();
    if (status === 'AUSENTE') updates.cancelled_at = new Date().toISOString();

    await supabase.from('tickets').update(updates).eq('id', currentTicket.id);
    
    if (status !== 'ATENDIMENTO') {
      setCurrentTicket(null);
    } else {
        setCurrentTicket({ ...currentTicket, status: 'ATENDIMENTO' });
    }
    setLoadingAction(false);
  };

  const handleRecall = async () => {
    if (!currentTicket) return;
    await supabase.from('tickets').update({ called_at: new Date().toISOString() }).eq('id', currentTicket.id);
    alert('Chamado novamente no painel.');
  };

  if (!selectedDeskId) {
    return <DeskSelector onSelect={setSelectedDeskId} />;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[calc(100vh-140px)]">
      
      {/* Coluna Esquerda: Status da Fila */}
      <div className="lg:col-span-1 space-y-4">
        <Card className="h-full flex flex-col">
            <CardHeader>
                <div className="flex justify-between items-center">
                    <CardTitle className="text-sm font-medium uppercase tracking-wider text-muted-foreground">Fila de Espera</CardTitle>
                    <Badge variant="secondary">{deskName}</Badge>
                </div>
            </CardHeader>
            <CardContent className="flex-grow flex flex-col justify-center gap-4">
                <Card className="bg-red-50 border-red-100">
                    <CardContent className="p-6 text-center">
                        <span className="text-5xl font-bold text-red-600 block mb-1">{queueStats.priority}</span>
                        <span className="text-red-800 font-bold text-sm uppercase">Prioritários</span>
                    </CardContent>
                </Card>
                <Card className="bg-blue-50 border-blue-100">
                     <CardContent className="p-6 text-center">
                        <span className="text-5xl font-bold text-blue-600 block mb-1">{queueStats.normal}</span>
                        <span className="text-blue-800 font-bold text-sm uppercase">Normais</span>
                    </CardContent>
                </Card>
            </CardContent>
             <CardFooter>
                <Button variant="ghost" className="w-full text-muted-foreground hover:text-destructive" onClick={() => { localStorage.removeItem('sf_desk_id'); setSelectedDeskId(null); }}>
                    Trocar de Guichê
                </Button>
             </CardFooter>
        </Card>
      </div>

      {/* Coluna Direita: Área de Ação */}
      <div className="lg:col-span-2">
         {currentTicket ? (
             <Card className={`h-full flex flex-col overflow-hidden border-t-8 ${currentTicket.priority ? 'border-t-red-500' : 'border-t-blue-500'}`}>
                 <div className="p-8 bg-slate-50 border-b">
                     <div className="flex justify-between items-start">
                        <div>
                            <Badge className={`mb-3 text-sm px-3 py-1 ${currentTicket.priority ? 'bg-red-500 hover:bg-red-600' : 'bg-blue-500 hover:bg-blue-600'}`}>
                                {currentTicket.priority ? 'PRIORIDADE' : 'NORMAL'}
                            </Badge>
                            <h1 className="text-4xl font-bold mb-2 tracking-tight">{currentTicket.client_name}</h1>
                            <p className="text-xl text-muted-foreground flex items-center gap-2">
                                <TicketIcon size={20} />
                                {currentTicket.services?.name}
                            </p>
                        </div>
                        <div className="text-right">
                             <span className="text-5xl font-black text-slate-200">#{currentTicket.id.substring(0,4)}</span>
                        </div>
                     </div>
                     {currentTicket.has_device && (
                         <div className="mt-6 bg-white border p-4 rounded-lg flex items-center gap-4 shadow-sm">
                             <div className="bg-orange-100 text-orange-600 p-2 rounded"><Monitor size={24}/></div>
                             <div>
                                 <p className="text-xs text-muted-foreground font-semibold uppercase">Porte de Aparelho - IMEI</p>
                                 <p className="text-lg font-mono font-bold tracking-widest text-slate-800">{currentTicket.imei}</p>
                             </div>
                         </div>
                     )}
                 </div>

                 {/* Ações */}
                 <div className="p-8 flex-grow flex flex-col justify-center bg-white">
                     <div className="grid grid-cols-2 gap-4">
                        {currentTicket.status === 'CHAMADO' && (
                            <Button 
                                onClick={() => updateStatus('ATENDIMENTO')} 
                                disabled={loadingAction}
                                className="col-span-2 h-20 text-xl gap-3 bg-green-600 hover:bg-green-700 shadow-md transition-all active:scale-[0.98]"
                            >
                                <Play size={24} fill="currentColor" /> INICIAR ATENDIMENTO
                            </Button>
                        )}

                        {currentTicket.status === 'ATENDIMENTO' && (
                            <Button 
                                onClick={() => updateStatus('FINALIZADO')}
                                disabled={loadingAction}
                                variant="default"
                                className="col-span-2 h-20 text-xl gap-3 bg-slate-800 hover:bg-slate-900 shadow-md transition-all active:scale-[0.98]"
                            >
                                <CheckSquare size={24} /> FINALIZAR ATENDIMENTO
                            </Button>
                        )}
                        
                        <Button 
                            onClick={handleRecall}
                            disabled={loadingAction}
                            variant="secondary"
                            className="h-16 text-lg border-2 border-yellow-100 bg-yellow-50 text-yellow-800 hover:bg-yellow-100"
                        >
                            <Megaphone size={20} /> Chamar Novamente
                        </Button>

                        <Button 
                             onClick={() => { if(confirm('Marcar como ausente?')) updateStatus('AUSENTE'); }}
                             disabled={loadingAction}
                             variant="destructive"
                             className="h-16 text-lg"
                        >
                            <XCircle size={20} className="mr-2"/> Ausente
                        </Button>
                     </div>
                 </div>
                 
                 <div className="bg-slate-100 p-2 text-center text-xs text-muted-foreground border-t">
                     Status atual: <span className="font-bold uppercase">{currentTicket.status}</span>
                 </div>
             </Card>
         ) : (
             // Estado "Livre"
             <Card className="h-full flex flex-col items-center justify-center p-8 text-center border-dashed border-2">
                 <div className="w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mb-6">
                    <Users size={40} className="text-slate-400" />
                 </div>
                 <h2 className="text-2xl font-bold text-slate-700 mb-2">Pronto para atender</h2>
                 <p className="text-muted-foreground max-w-xs mb-8">Nenhum ticket selecionado. Clique abaixo para chamar o próximo da fila.</p>
                 
                 <Button 
                    onClick={handleCallNext}
                    disabled={loadingAction}
                    size="lg"
                    className="h-16 px-12 text-xl shadow-lg shadow-blue-900/20"
                 >
                     <RefreshCw size={24} className={`mr-2 ${loadingAction ? 'animate-spin' : ''}`} />
                     {loadingAction ? 'Buscando...' : 'CHAMAR PRÓXIMO'}
                 </Button>
             </Card>
         )}
      </div>
    </div>
  );
}