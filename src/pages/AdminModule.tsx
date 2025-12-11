import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../supabaseClient';
import type { Database } from '../types/supabase';
import { Plus, Trash2, Edit, Save, Settings, Monitor, Briefcase } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Service = Database['public']['Tables']['services']['Row'];
type Desk = Database['public']['Tables']['desks']['Row'];
type Setting = Database['public']['Tables']['settings']['Row'];

const serviceSchema = z.object({
  name: z.string().min(3, 'Nome muito curto'),
  description: z.string().optional(),
  active: z.boolean(),
});

const deskSchema = z.object({
  name: z.string().min(2, 'Nome muito curto'),
  is_active: z.boolean(),
});

export default function AdminModule() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Painel Administrativo</h2>
        <p className="text-muted-foreground">Gerencie serviços, pontos de atendimento e configurações globais.</p>
      </div>

      <Tabs defaultValue="services" className="space-y-4">
        <TabsList>
          <TabsTrigger value="services" className="gap-2"><Briefcase size={16}/> Serviços</TabsTrigger>
          <TabsTrigger value="desks" className="gap-2"><Monitor size={16}/> Guichês</TabsTrigger>
          <TabsTrigger value="settings" className="gap-2"><Settings size={16}/> Configurações</TabsTrigger>
        </TabsList>
        
        <TabsContent value="services" className="space-y-4">
          <ServicesPanel />
        </TabsContent>
        
        <TabsContent value="desks" className="space-y-4">
          <DesksPanel />
        </TabsContent>
        
        <TabsContent value="settings" className="space-y-4">
           <SettingsPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// --- SERVICES PANEL ---
function ServicesPanel() {
  const [services, setServices] = useState<Service[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<z.infer<typeof serviceSchema>>({
    resolver: zodResolver(serviceSchema),
    defaultValues: { active: true, description: '' }
  });

  const fetchServices = useCallback(async () => {
    const { data } = await supabase.from('services').select('*').order('name');
    if (data) setServices(data);
  }, []);

  useEffect(() => { fetchServices(); }, [fetchServices]);

  const onSubmit = async (data: z.infer<typeof serviceSchema>) => {
    if (editingId) {
      await supabase.from('services').update(data).eq('id', editingId);
    } else {
      await supabase.from('services').insert(data);
    }
    setIsOpen(false);
    reset();
    setEditingId(null);
    fetchServices();
  };

  const handleEdit = (service: Service) => {
      setEditingId(service.id);
      setValue('name', service.name);
      setValue('description', service.description || '');
      setValue('active', service.active);
      setIsOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (confirm('Tem certeza?')) {
      await supabase.from('services').delete().eq('id', id);
      fetchServices();
    }
  };

  const handleOpenChange = (open: boolean) => {
      setIsOpen(open);
      if (!open) {
          reset({ active: true, description: '' });
          setEditingId(null);
      }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
         <div>
             <CardTitle>Tipos de Serviço</CardTitle>
             <CardDescription>Gerencie os motivos de atendimento.</CardDescription>
         </div>
         <Button onClick={() => setIsOpen(true)} size="sm" className="gap-1"><Plus size={16}/> Novo Serviço</Button>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>Descrição</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {services.map((service) => (
              <TableRow key={service.id}>
                <TableCell className="font-medium">{service.name}</TableCell>
                <TableCell className="text-muted-foreground">{service.description || '-'}</TableCell>
                <TableCell>
                  <Badge variant={service.active ? 'default' : 'destructive'}>
                    {service.active ? 'Ativo' : 'Inativo'}
                  </Badge>
                </TableCell>
                <TableCell className="text-right space-x-2">
                  <Button variant="ghost" size="icon" onClick={() => handleEdit(service)}><Edit size={16} /></Button>
                  <Button variant="ghost" size="icon" className="text-red-500 hover:text-red-600" onClick={() => handleDelete(service.id)}><Trash2 size={16} /></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>

      <Dialog open={isOpen} onOpenChange={handleOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar Serviço' : 'Novo Serviço'}</DialogTitle>
            <DialogDescription>Preencha os dados do tipo de serviço abaixo.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 py-4">
            <div className="space-y-2">
                <Label htmlFor="name">Nome</Label>
                <Input id="name" {...register('name')} />
                {errors.name && <span className="text-red-500 text-xs">{errors.name.message}</span>}
            </div>
            <div className="space-y-2">
                <Label htmlFor="description">Descrição</Label>
                <Input id="description" {...register('description')} />
            </div>
            <div className="flex items-center justify-between rounded-lg border p-4">
                <div className="space-y-0.5">
                    <Label className="text-base">Status Ativo</Label>
                    <div className="text-sm text-muted-foreground">Desative para ocultar na triagem.</div>
                </div>
                <Switch 
                    checked={watch('active')}
                    onCheckedChange={(c) => setValue('active', c)}
                />
            </div>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>Cancelar</Button>
                <Button type="submit">Salvar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

// --- DESKS PANEL ---
function DesksPanel() {
    const [desks, setDesks] = useState<Desk[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
  
    const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<z.infer<typeof deskSchema>>({
      resolver: zodResolver(deskSchema),
      defaultValues: { is_active: true }
    });
  
    const fetchDesks = useCallback(async () => {
      const { data } = await supabase.from('desks').select('*').order('name');
      if (data) setDesks(data);
    }, []);

    useEffect(() => { fetchDesks(); }, [fetchDesks]);
  
    const onSubmit = async (data: z.infer<typeof deskSchema>) => {
      if (editingId) {
        await supabase.from('desks').update(data).eq('id', editingId);
      } else {
        await supabase.from('desks').insert(data);
      }
      setIsOpen(false);
      reset();
      setEditingId(null);
      fetchDesks();
    };
  
    const handleEdit = (desk: Desk) => {
        setEditingId(desk.id);
        setValue('name', desk.name);
        setValue('is_active', desk.is_active);
        setIsOpen(true);
    };

    const handleDelete = async (id: string) => {
        if (confirm('Tem certeza?')) {
            await supabase.from('desks').delete().eq('id', id);
            fetchDesks();
        }
    };
    
    const handleOpenChange = (open: boolean) => {
        setIsOpen(open);
        if (!open) {
            reset({ is_active: true });
            setEditingId(null);
        }
    }
  
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div>
                <CardTitle>Guichês de Atendimento</CardTitle>
                <CardDescription>Pontos físicos onde os operadores atendem.</CardDescription>
            </div>
            <Button onClick={() => setIsOpen(true)} size="sm" className="gap-1"><Plus size={16}/> Novo Guichê</Button>
        </CardHeader>
        <CardContent>
             <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {desks.map((desk) => (
                    <Card key={desk.id} className="flex flex-row items-center justify-between p-4 space-y-0">
                        <div className="flex flex-col gap-1">
                            <span className="font-bold text-lg">{desk.name}</span>
                            <Badge variant={desk.is_active ? 'outline' : 'destructive'} className="w-fit text-xs">
                                {desk.is_active ? 'Ativo' : 'Inativo'}
                            </Badge>
                        </div>
                        <div className="flex gap-1">
                            <Button variant="ghost" size="icon" onClick={() => handleEdit(desk)}><Edit size={16}/></Button>
                            <Button variant="ghost" size="icon" className="text-red-500" onClick={() => handleDelete(desk.id)}><Trash2 size={16}/></Button>
                        </div>
                    </Card>
                ))}
             </div>
        </CardContent>

        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{editingId ? 'Editar Guichê' : 'Novo Guichê'}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 py-4">
                    <div className="space-y-2">
                        <Label htmlFor="desk-name">Nome do Guichê (ex: Mesa 01)</Label>
                        <Input id="desk-name" {...register('name')} />
                        {errors.name && <span className="text-red-500 text-xs">{errors.name.message}</span>}
                    </div>
                     <div className="flex items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                            <Label className="text-base">Status Ativo</Label>
                        </div>
                        <Switch 
                            checked={watch('is_active')}
                            onCheckedChange={(c) => setValue('is_active', c)}
                        />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>Cancelar</Button>
                        <Button type="submit">Salvar</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
      </Card>
    );
  }

// --- SETTINGS PANEL ---
async function fetchSettingsData() {
    const { data } = await supabase.from('settings').select('*').order('key');
    return data || [];
}

function SettingsPanel() {
    const [settings, setSettings] = useState<Setting[]>([]);
    const [localValues, setLocalValues] = useState<Record<string, string>>({});
    const [savingId, setSavingId] = useState<string | null>(null);
  
    useEffect(() => {
        let mounted = true;
        fetchSettingsData().then(data => {
            if (mounted) setSettings(data);
        });
        return () => { mounted = false; };
    }, []);

    const handleChange = (id: string, newValue: string) => {
        setLocalValues(prev => ({ ...prev, [id]: newValue }));
    };

    const handleSave = async (setting: Setting) => {
        const newValue = localValues[setting.id] !== undefined ? localValues[setting.id] : (setting.value ?? '');
        
        setSavingId(setting.id);
        
        // Validation basic
        if (setting.key === 'DISPLAY_THEME' && !['LIGHT', 'DARK'].includes(newValue)) {
            alert('Tema inválido');
            setSavingId(null);
            return;
        }

        await supabase.from('settings').update({ 
            value: newValue, 
            updated_at: new Date().toISOString() 
        }).eq('id', setting.id);
        
        const updatedData = await fetchSettingsData();
        setSettings(updatedData);
        setSavingId(null);
        
        // Clear local override after successful save to sync with server
        setLocalValues(prev => {
            const next = { ...prev };
            delete next[setting.id];
            return next;
        });
    };
  
    return (
      <Card>
        <CardHeader>
            <CardTitle>Configurações Globais</CardTitle>
            <CardDescription>Parâmetros do sistema.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
            {settings.map(setting => {
                const currentValue = localValues[setting.id] !== undefined ? localValues[setting.id] : (setting.value || '');
                const isModified = localValues[setting.id] !== undefined && localValues[setting.id] !== setting.value;

                return (
                    <div key={setting.id} className="grid w-full items-center gap-1.5 p-4 border rounded-lg bg-slate-50/50">
                        <div className="flex justify-between items-start mb-2">
                             <div>
                                <Label className="text-base font-semibold">{setting.key}</Label>
                                <p className="text-sm text-muted-foreground">{setting.description}</p>
                             </div>
                             {isModified && <Badge variant="secondary">Modificado</Badge>}
                        </div>
                        
                        <div className="flex gap-4 items-center">
                            <div className="flex-grow">
                                {setting.key === 'DISPLAY_THEME' ? (
                                    <Select 
                                        value={currentValue} 
                                        onValueChange={(val) => handleChange(setting.id, val)}
                                    >
                                        <SelectTrigger className="w-full bg-white">
                                            <SelectValue placeholder="Selecione um tema" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="LIGHT">Claro (Light)</SelectItem>
                                            <SelectItem value="DARK">Escuro (Dark)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                ) : setting.key === 'PRIORITY_WEIGHT' ? (
                                    <div className="flex items-center gap-4 bg-white p-2 border rounded-md">
                                        <Input 
                                            type="range" 
                                            min="1" 
                                            max="10" 
                                            step="1"
                                            value={currentValue}
                                            onChange={(e) => handleChange(setting.id, e.target.value)}
                                            className="flex-grow h-10"
                                        />
                                        <span className="font-mono text-xl font-bold w-12 text-center border-l pl-4">
                                            {currentValue}
                                        </span>
                                    </div>
                                ) : setting.key === 'ENABLE_PRINTING' ? (
                                     <div className="flex items-center space-x-2">
                                        <Switch 
                                            id={`switch-${setting.id}`}
                                            checked={currentValue === 'TRUE'}
                                            onCheckedChange={(c) => handleChange(setting.id, c ? 'TRUE' : 'FALSE')}
                                        />
                                        <Label htmlFor={`switch-${setting.id}`}>{currentValue === 'TRUE' ? 'Habilitado' : 'Desabilitado'}</Label>
                                     </div>
                                ) : (
                                    <Input 
                                        value={currentValue}
                                        onChange={(e) => handleChange(setting.id, e.target.value)} 
                                        className="bg-white"
                                    />
                                )}
                            </div>
                            
                            <Button 
                                onClick={() => handleSave(setting)} 
                                disabled={!isModified || savingId === setting.id}
                                className={isModified ? "bg-green-600 hover:bg-green-700" : ""}
                            >
                                {savingId === setting.id ? <Settings className="animate-spin" size={16}/> : <Save size={16} />}
                                <span className="ml-2 hidden md:inline">Salvar</span>
                            </Button>
                        </div>
                    </div>
                );
            })}
        </CardContent>
      </Card>
    );
  }