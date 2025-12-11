import { useEffect, useState, useRef, useCallback } from 'react';
import { supabase } from '../supabaseClient';
import type { Database } from '../types/supabase';
import { Monitor, Clock } from 'lucide-react';
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type Ticket = Database['public']['Tables']['tickets']['Row'] & {
  desks: { name: string } | null;
  services: { name: string } | null;
};

// Configuração de temas
const themes = {
    DARK: {
        bg: 'bg-slate-950',
        text: 'text-white',
        cardBg: 'bg-slate-100', // Card principal (branco no escuro para destaque)
        cardText: 'text-slate-900',
        secondaryBg: 'bg-slate-900', // Lateral
        secondaryBorder: 'border-slate-800',
        historyCardBg: 'bg-slate-800/50',
        historyText: 'text-white',
        subText: 'text-slate-400'
    },
    LIGHT: {
        bg: 'bg-slate-50',
        text: 'text-slate-900',
        cardBg: 'bg-white', // Card principal (branco com sombra forte no claro)
        cardText: 'text-slate-900',
        secondaryBg: 'bg-white', // Lateral
        secondaryBorder: 'border-slate-200',
        historyCardBg: 'bg-slate-100',
        historyText: 'text-slate-800',
        subText: 'text-slate-500'
    }
};

// Shared AudioContext to handle browser autoplay policy
let sharedAudioContext: AudioContext | null = null;

const getAudioContext = () => {
    if (!sharedAudioContext) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContext) {
            sharedAudioContext = new AudioContext();
        }
    }
    return sharedAudioContext;
};

const useAudioAlert = () => {
    const playTone = useCallback(() => {
        try {
            const ctx = getAudioContext();
            if (!ctx) return;

            // Tentativa de desbloqueio (se já houver interação prévia)
            if (ctx.state === 'suspended') {
                ctx.resume().catch(e => console.log("Audio waiting interaction", e));
            }
            
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            
            osc.connect(gain);
            gain.connect(ctx.destination);
            
            osc.type = 'sine';
            osc.frequency.setValueAtTime(500, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(1000, ctx.currentTime + 0.1);
            
            gain.gain.setValueAtTime(0.1, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
            
            osc.start();
            osc.stop(ctx.currentTime + 0.5);
        } catch (e) {
            console.error("Audio error", e);
        }
    }, []);
    return playTone;
};

export default function DisplayModule() {
  const [lastCalled, setLastCalled] = useState<Ticket | null>(null);
  const [history, setHistory] = useState<Ticket[]>([]);
  const [currentTheme, setCurrentTheme] = useState<'DARK' | 'LIGHT'>('DARK');
  
  const playAlert = useAudioAlert();
  const lastTicketIdRef = useRef<string | null>(null);

  // Carregar tema
  useEffect(() => {
      const fetchTheme = async () => {
          const { data } = await supabase.from('settings').select('value').eq('key', 'DISPLAY_THEME').single();
          if (data && (data.value === 'LIGHT' || data.value === 'DARK')) {
              setCurrentTheme(data.value);
          }
      };
      fetchTheme();

      // Subscription para mudança de tema em tempo real
      const themeSub = supabase.channel('public:settings')
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'settings', filter: "key=eq.DISPLAY_THEME" }, (payload) => {
              if (payload.new.value === 'LIGHT' || payload.new.value === 'DARK') {
                  setCurrentTheme(payload.new.value as 'LIGHT' | 'DARK');
              }
          })
          .subscribe();
      
      return () => { supabase.removeChannel(themeSub); };
  }, []);

  const styles = themes[currentTheme];

  const fetchRecent = useCallback(async () => {
    const { data } = await supabase
      .from('tickets')
      .select('*, desks(name), services(name)')
      .not('called_at', 'is', null) // Traz todos que já foram chamados
      .order('called_at', { ascending: false }) // Do mais recente para o mais antigo
      .limit(6); // Pega o atual + 5 de histórico

    if (data && data.length > 0) {
      // Cast forçado pois o Supabase retorna tipos ligeiramente diferentes no join
      const newest = data[0] as unknown as Ticket;
      const others = data.slice(1) as unknown as Ticket[];
      
      setLastCalled(newest);
      setHistory(others);

      // Checa se o ticket mudou ou foi rechamado (pelo timestamp called_at) para tocar som
      // Só toca som se o ticket mais recente foi "CHAMADO" agora (evita tocar som se eu recarregar a página e o ultimo já estiver em atendimento)
      const isNewCall = newest.status === 'CHAMADO';
      const ticketSignature = `${newest.id}-${newest.called_at}`;
      
      if (isNewCall && lastTicketIdRef.current !== ticketSignature) {
          playAlert();
          lastTicketIdRef.current = ticketSignature;
          
          // Flash effect
          const el = document.getElementById('display-root');
          if (el) {
              el.classList.add('invert'); // Inverte cores para flash visual
              setTimeout(() => el.classList.remove('invert'), 200);
          }
      } else if (lastTicketIdRef.current !== ticketSignature) {
          // Atualiza ref silenciosamente se foi só load de página
          lastTicketIdRef.current = ticketSignature;
      }
    }
  }, [playAlert]);

  useEffect(() => {
    fetchRecent(); // eslint-disable-line react-hooks/set-state-in-effect -- Safe async fetch

    const subscription = supabase
      .channel('public:tickets')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tickets' }, () => {
         // Atualiza a cada mudança de ticket (chamar, atender, finalizar)
         fetchRecent();
      })
      .subscribe();

    return () => { supabase.removeChannel(subscription); };
  }, [fetchRecent]);

  // Tela cheia ao clicar e desbloqueio de áudio
  const handleInteraction = () => {
      // Unlock audio on first interaction
      const ctx = getAudioContext();
      if (ctx && ctx.state === 'suspended') {
          ctx.resume();
      }

      if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(e => console.log(e));
      } else {
          if (document.exitFullscreen) {
            document.exitFullscreen(); 
          }
      }
  };

  return (
    <div id="display-root" onClick={handleInteraction} className={`fixed inset-0 ${styles.bg} ${styles.text} flex overflow-hidden cursor-none transition-colors duration-500`}>
      {/* Área Principal (Esquerda - 70%) */}
      <div className={`w-2/3 flex flex-col items-center justify-center p-12 border-r ${styles.secondaryBorder} relative`}>
        <div className="absolute top-8 left-8 flex items-center gap-3 opacity-60">
            <Monitor size={32} className="text-blue-500" /> 
            <span className="text-xl font-mono tracking-[0.3em] font-light">SGF DISPLAY</span>
        </div>

        {lastCalled ? (
             <div className="text-center w-full animate-in zoom-in duration-500 fade-in slide-in-from-bottom-10">
                <div className="mb-12">
                     <Badge className={`px-8 py-2 rounded-full text-2xl font-bold tracking-widest uppercase mb-8 border-none ${lastCalled.priority ? 'bg-red-600 text-white animate-pulse shadow-[0_0_30px_rgba(220,38,38,0.5)]' : 'bg-blue-600 text-white shadow-[0_0_30px_rgba(37,99,235,0.5)]'}`}>
                         {lastCalled.priority ? 'Atendimento Preferencial' : 'Atendimento Normal'}
                     </Badge>
                     {/* <h2 className={`${styles.subText} text-4xl uppercase tracking-[0.2em] mb-4 font-light`}>Cliente</h2> */}
                     <h1 className={`text-[7rem] md:text-[9rem] font-black ${styles.text} leading-none break-words mb-16 drop-shadow-2xl tracking-tighter`}>
                         {lastCalled.client_name}
                     </h1>
                </div>

                <Card className={`${styles.cardBg} ${styles.cardText} rounded-3xl p-10 inline-block min-w-[60%] shadow-[0_20px_50px_rgba(0,0,0,0.3)] border-none transform scale-110`}>
                    <h3 className="text-slate-500 text-4xl uppercase tracking-[0.1em] font-bold mb-4">Dirija-se à</h3>
                    <div className="text-[8rem] leading-none font-black text-blue-700">
                        {lastCalled.desks?.name || '---'}
                    </div>
                </Card>
                
                <div className={`mt-20 text-3xl ${styles.subText} font-light flex items-center justify-center gap-3`}>
                    <span className="w-2 h-2 bg-current rounded-full"></span>
                    {lastCalled.services?.name}
                    <span className="w-2 h-2 bg-current rounded-full"></span>
                </div>
             </div>
        ) : (
            <div className="text-center opacity-30 animate-pulse">
                <h1 className="text-7xl font-bold tracking-tighter">Aguardando Chamada...</h1>
            </div>
        )}
      </div>

      {/* Histórico (Direita - 30%) */}
      <div className={`w-1/3 ${styles.secondaryBg} flex flex-col border-l ${styles.secondaryBorder}`}>
          <div className={`p-8 shadow-md z-10 border-b ${styles.secondaryBorder}`}>
              <h3 className={`text-2xl font-bold ${styles.text} flex items-center gap-3 tracking-wide`}>
                  <Clock size={28} className="text-blue-500" /> CHAMADAS ANTERIORES
              </h3>
          </div>
          <div className="flex-grow overflow-hidden p-8 space-y-6">
              {history.map((ticket, index) => (
                  <Card key={ticket.id} className={`${styles.historyCardBg} p-6 rounded-2xl border-l-[10px] hover:brightness-110 transition-all border-y-0 border-r-0 shadow-sm`} style={{ borderColor: ticket.priority ? '#dc2626' : '#3b82f6', opacity: 1 - (index * 0.15) }}>
                      <div className="flex justify-between items-start mb-3">
                        <span className={`text-2xl font-bold ${styles.historyText} truncate w-3/4`}>{ticket.client_name}</span>
                        <span className={`text-sm font-mono opacity-70 ${styles.historyText} px-2 py-1 rounded border`}>{ticket.called_at?.substring(11,16)}</span>
                      </div>
                      <div className="flex justify-between items-end">
                          <span className={`${styles.historyText} opacity-80 text-lg font-medium`}>{ticket.desks?.name}</span>
                          {ticket.priority && <Badge variant="destructive" className="text-xs">Prioridade</Badge>}
                      </div>
                      <div className="mt-2 text-xs opacity-50 uppercase tracking-wider font-bold">
                          {ticket.status}
                      </div>
                  </Card>
              ))}
              {history.length === 0 && (
                  <p className={`text-center mt-20 text-xl italic ${styles.subText}`}>Histórico vazio.</p>
              )}
          </div>
          <div className={`p-6 text-center text-sm border-t ${styles.secondaryBorder} font-mono opacity-50`}>
              SGF v1.0 • FilaCerta System
          </div>
      </div>
    </div>
  );
}