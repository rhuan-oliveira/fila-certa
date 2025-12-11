import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { supabase } from '../supabaseClient';
import type { Database } from '../types/supabase';
import { Printer, CheckCircle, Smartphone } from 'lucide-react';

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

type Service = Database['public']['Tables']['services']['Row'];

// Zod Schema com refinamento condicional
const triageSchema = z.object({
  client_name: z.string().min(3, 'Nome deve ter pelo menos 3 letras'),
  service_id: z.string().uuid('Selecione um serviço'),
  priority: z.boolean(),
  has_device: z.boolean(),
  imei: z.string().optional(),
}).superRefine((data, ctx) => {
  if (data.has_device) {
    if (!data.imei || data.imei.length < 5) { // Validação simplificada de IMEI
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "IMEI é obrigatório para porte de aparelho",
        path: ["imei"],
      });
    }
  }
});

type TriageFormData = z.infer<typeof triageSchema>;

export default function TriageModule() {
  const [services, setServices] = useState<Service[]>([]);
  const [lastTicket, setLastTicket] = useState<{ name: string, number: number } | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [enablePrinting, setEnablePrinting] = useState(false);

  const { register, handleSubmit, watch, reset, setValue, formState: { errors, isSubmitting } } = useForm<TriageFormData>({
    resolver: zodResolver(triageSchema),
    defaultValues: {
      priority: false,
      has_device: false,
    }
  });

  const hasDevice = watch('has_device');
  const serviceId = watch('service_id');

  useEffect(() => {
    // Carregar serviços ativos
    supabase.from('services').select('*').eq('active', true).order('name')
      .then(({ data }) => { if (data) setServices(data) });

    // Checar configuração de impressão
    supabase.from('settings').select('value').eq('key', 'ENABLE_PRINTING').single()
      .then(({ data }) => { if (data?.value === 'TRUE') setEnablePrinting(true) });
  }, []);

  const onSubmit = async (data: TriageFormData) => {
    try {
      const { data: ticketData, error } = await supabase.from('tickets').insert({
        client_name: data.client_name,
        service_id: data.service_id,
        priority: data.priority,
        has_device: data.has_device,
        imei: data.imei || null,
        status: 'AGUARDANDO'
      }).select().single();

      if (error) throw error;

      // Sucesso
      setLastTicket({ name: ticketData.client_name, number: 0 });
      setShowModal(true);
      
      // Auto-fechar modal e resetar
      setTimeout(() => {
        setShowModal(false);
        reset({ priority: false, has_device: false, client_name: '', imei: '', service_id: '' });
      }, 3000);

      if (enablePrinting) {
        console.log("IMPRIMINDO TICKET...", ticketData);
      }

    } catch (err) {
      alert('Erro ao criar ticket: ' + JSON.stringify(err));
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-4">
      <Card className="shadow-lg border-t-4 border-t-blue-600">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-2xl">
            <Printer className="text-blue-600" /> Triagem / Recepção
          </CardTitle>
          <CardDescription>Registre a chegada do cidadão para gerar senha.</CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
            
            {/* Nome */}
            <div className="space-y-2">
                <Label htmlFor="client_name" className="text-lg">Nome Completo</Label>
                <Input 
                  id="client_name"
                  {...register('client_name')} 
                  className="text-lg h-12"
                  placeholder="Ex: Maria da Silva" 
                  autoFocus
                />
                {errors.client_name && <p className="text-red-500 text-sm">{errors.client_name.message}</p>}
            </div>

            {/* Serviço */}
            <div className="space-y-4">
                <Label className="text-lg">Tipo de Serviço</Label>
                {/* RadioGroup Controlado manualmente para integrar com RHF */}
                <RadioGroup 
                    onValueChange={(val) => setValue('service_id', val)} 
                    value={serviceId}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                >
                    {services.map(service => (
                        <div key={service.id}>
                             <RadioGroupItem value={service.id} id={service.id} className="peer sr-only" />
                             <Label
                                htmlFor={service.id}
                                className="flex flex-col items-center justify-between rounded-md border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary peer-data-[state=checked]:bg-blue-50 cursor-pointer transition-all text-center h-full"
                             >
                                <span className="text-xl font-semibold">{service.name}</span>
                                {service.description && <span className="text-xs text-muted-foreground mt-1">{service.description}</span>}
                             </Label>
                        </div>
                    ))}
                </RadioGroup>
                {errors.service_id && <p className="text-red-500 text-sm">{errors.service_id.message}</p>}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 bg-slate-50 rounded-lg border">
                {/* Prioridade */}
                <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                        <Label className="text-base font-bold">Atendimento Prioritário</Label>
                        <p className="text-sm text-muted-foreground">Idosos, gestantes, PNE.</p>
                    </div>
                    <Switch 
                        checked={watch('priority')}
                        onCheckedChange={(c) => setValue('priority', c)}
                    />
                </div>

                {/* Porte de Aparelho */}
                <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                        <Label className="text-base font-bold flex items-center gap-1"><Smartphone size={16}/> Porte de Aparelho</Label>
                        <p className="text-sm text-muted-foreground">Cidadão trouxe equipamento?</p>
                    </div>
                    <Switch 
                        checked={watch('has_device')}
                        onCheckedChange={(c) => setValue('has_device', c)}
                    />
                </div>

                {/* Campo Condicional IMEI */}
                {hasDevice && (
                    <div className="md:col-span-2 pt-4 animate-in fade-in slide-in-from-top-2">
                        <Label htmlFor="imei" className="text-base text-orange-700">Informe o IMEI do Aparelho</Label>
                        <Input 
                            id="imei"
                            {...register('imei')} 
                            className="mt-1 border-orange-300 focus-visible:ring-orange-500" 
                            placeholder="Digite os 15 dígitos..." 
                        />
                        {errors.imei && <p className="text-red-500 text-sm mt-1">{errors.imei.message}</p>}
                    </div>
                )}
            </div>

            <Button 
                type="submit" 
                size="lg"
                disabled={isSubmitting}
                className="w-full text-lg h-14 font-bold"
            >
                {isSubmitting ? 'Gerando Senha...' : 'Emitir Senha'}
            </Button>

          </form>
        </CardContent>
      </Card>

      {/* Modal de Sucesso */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="sm:max-w-sm text-center">
            <DialogHeader>
                 <div className="mx-auto w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-4">
                    <CheckCircle size={40} />
                 </div>
                 <DialogTitle className="text-2xl text-center">Senha Gerada!</DialogTitle>
                 <DialogDescription className="text-center text-lg">
                    Cliente <strong>{lastTicket?.name}</strong> adicionado à fila.
                 </DialogDescription>
            </DialogHeader>
            {enablePrinting && <p className="text-xs text-muted-foreground animate-pulse">Imprimindo ticket...</p>}
            <DialogFooter>
                <Button variant="secondary" className="w-full" onClick={() => setShowModal(false)}>Fechar (Auto)</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}