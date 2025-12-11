import { BrowserRouter as Router, Routes, Route, Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import { LogOut, LayoutDashboard, MonitorPlay, Ticket, Settings } from 'lucide-react';
import AdminModule from './pages/AdminModule';
import TriageModule from './pages/TriageModule';
import OperatorModule from './pages/OperatorModule';
import DisplayModule from './pages/DisplayModule';

// ShadCN Components
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardContent, CardFooter, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const { user } = useAuth();

  // Se já estiver logado, redireciona
  useEffect(() => {
    if (user) navigate('/');
  }, [user, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
        setError(error.message);
    } else {
        navigate('/');
    }
    setLoading(false);
  };

  const handleSignUp = async () => {
     setLoading(true);
     setError(null);
     const { error } = await supabase.auth.signUp({ email, password });
     if (error) setError(error.message);
     else alert('Verifique seu email para confirmar o cadastro!');
     setLoading(false);
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50">
      <Card className="w-[350px] shadow-lg">
        <CardHeader>
          <CardTitle className="text-2xl text-center">FilaCerta SGF</CardTitle>
          <CardDescription className="text-center">Acesse o sistema para continuar</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
               <Label htmlFor="email">Email</Label>
               <Input 
                 id="email" 
                 type="email" 
                 placeholder="seu@email.com" 
                 value={email}
                 onChange={(e) => setEmail(e.target.value)}
                 required
               />
            </div>
            <div className="space-y-2">
               <Label htmlFor="password">Senha</Label>
               <Input 
                 id="password" 
                 type="password" 
                 placeholder="••••••" 
                 value={password}
                 onChange={(e) => setPassword(e.target.value)}
                 required
               />
            </div>
            {error && <div className="text-sm text-red-500 font-medium">{error}</div>}
            
            <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Carregando...' : 'Entrar'}
            </Button>
          </form>
        </CardContent>
        <CardFooter>
            <Button variant="outline" onClick={handleSignUp} className="w-full" disabled={loading}>
                Cadastrar (Dev Mode)
            </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

function PrivateRoute({ children, roles }: { children: React.ReactNode, roles?: string[] }) {
  const { user, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) return <div className="min-h-screen flex items-center justify-center">Carregando...</div>;
  
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (roles && profile && !roles.includes(profile.role)) {
     return (
       <div className="min-h-screen flex items-center justify-center flex-col gap-4">
         <h1 className="text-2xl font-bold text-red-600">Acesso Negado</h1>
         <p className="text-gray-500">Seu perfil ({profile.role}) não tem permissão para esta área.</p>
         <Link to="/"><Button>Voltar</Button></Link>
       </div>
     );
  }

  return <>{children}</>;
}

function Layout({ children }: { children: React.ReactNode }) {
    const { signOut, profile } = useAuth();
    return (
        <div className="min-h-screen bg-slate-50/50 flex flex-col">
        <header className="bg-white border-b sticky top-0 z-10">
          <nav className="container mx-auto px-4 h-16 flex justify-between items-center">
            <Link to="/" className="text-xl font-bold flex items-center gap-2 text-slate-900">
                FilaCerta
                <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200 uppercase tracking-wide text-slate-600">
                    {profile?.role}
                </span>
            </Link>
            
            <div className="flex items-center gap-6">
                <ul className="hidden md:flex space-x-6 text-sm font-medium text-slate-600">
                    <li><Link to="/triage" className="hover:text-primary flex items-center gap-1"><Ticket size={16}/> Triagem</Link></li>
                    <li><Link to="/operator" className="hover:text-primary flex items-center gap-1"><MonitorPlay size={16}/> Operador</Link></li>
                    {profile?.role === 'ADMIN' && (
                        <li><Link to="/admin" className="hover:text-primary flex items-center gap-1"><Settings size={16}/> Admin</Link></li>
                    )}
                </ul>
                <Button variant="ghost" size="sm" onClick={signOut} className="text-slate-500 hover:text-red-600">
                    <LogOut size={16} className="mr-2" /> Sair
                </Button>
            </div>
          </nav>
        </header>

        <main className="flex-grow container mx-auto p-4 md:p-8">
          {children}
        </main>
      </div>
    )
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/login" element={<Login />} />
          
          <Route path="/" element={
            <PrivateRoute>
              <Layout>
                  <div className="text-center py-12 max-w-4xl mx-auto">
                      <h1 className="text-4xl font-bold text-slate-900 mb-4 tracking-tight">Painel de Controle</h1>
                      <p className="text-slate-500 mb-12 text-lg">Selecione um módulo para começar a operação.</p>
                      
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                          <Link to="/triage">
                              <Card className="hover:shadow-lg transition-all hover:border-blue-500 cursor-pointer h-full group">
                                  <CardHeader>
                                      <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-lg flex items-center justify-center mb-4 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                                          <Ticket size={24} />
                                      </div>
                                      <CardTitle>Triagem</CardTitle>
                                      <CardDescription>Recepção e emissão de senhas</CardDescription>
                                  </CardHeader>
                              </Card>
                          </Link>

                          <Link to="/operator">
                              <Card className="hover:shadow-lg transition-all hover:border-green-500 cursor-pointer h-full group">
                                  <CardHeader>
                                      <div className="w-12 h-12 bg-green-100 text-green-600 rounded-lg flex items-center justify-center mb-4 group-hover:bg-green-600 group-hover:text-white transition-colors">
                                          <MonitorPlay size={24} />
                                      </div>
                                      <CardTitle>Operador</CardTitle>
                                      <CardDescription>Atendimento e chamada de painel</CardDescription>
                                  </CardHeader>
                              </Card>
                          </Link>

                          <Link to="/admin">
                              <Card className="hover:shadow-lg transition-all hover:border-purple-500 cursor-pointer h-full group">
                                  <CardHeader>
                                      <div className="w-12 h-12 bg-purple-100 text-purple-600 rounded-lg flex items-center justify-center mb-4 group-hover:bg-purple-600 group-hover:text-white transition-colors">
                                          <LayoutDashboard size={24} />
                                      </div>
                                      <CardTitle>Administrativo</CardTitle>
                                      <CardDescription>Configurações e relatórios</CardDescription>
                                  </CardHeader>
                              </Card>
                          </Link>
                      </div>
                      
                      <div className="mt-12 flex justify-center">
                           <Link to="/display" target="_blank">
                                <Button variant="secondary" className="gap-2">
                                    <MonitorPlay size={16} /> Abrir Painel TV (Nova Aba)
                                </Button>
                           </Link>
                      </div>
                  </div>
              </Layout>
            </PrivateRoute>
          } />

          <Route path="/admin" element={
            <PrivateRoute roles={['ADMIN']}>
              <Layout><AdminModule /></Layout>
            </PrivateRoute>
          } />

          <Route path="/triage" element={
            <PrivateRoute>
              <Layout><TriageModule /></Layout>
            </PrivateRoute>
          } />

           <Route path="/operator" element={
            <PrivateRoute>
              <Layout><OperatorModule /></Layout>
            </PrivateRoute>
          } />

        </Routes>
        {/* Public Routes */}
        <Routes>
           <Route path="/display" element={<DisplayModule />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;