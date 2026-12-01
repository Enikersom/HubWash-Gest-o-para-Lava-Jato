import React, { useState, useEffect, useRef } from 'react';
import { LogIn, ShieldCheck, KeyRound, Lock } from 'lucide-react';
import { buscarUnidadesServidor } from '../services/apiSync';
import { db, collection, doc, onSnapshot, getDocs, query, where } from '../firebase';
import { UsuarioSistema } from '../types';

interface LoginOTPProps {
  onSuccess: (
    role?: 'master' | 'lavajato' | 'cliente',
    unidadeNome?: string,
    telaCliente?: 'login' | 'cadastro' | 'home',
    usuario?: UsuarioSistema
  ) => void;
  defaultRole?: 'master' | 'lavajato' | 'cliente';
}

const PIN_MASTER_PADRAO = '124020';

export default function LoginOTP({ onSuccess }: LoginOTPProps) {
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [validando, setValidando] = useState<boolean>(false);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [unidadeDestinoMsg, setUnidadeDestinoMsg] = useState<string>('');
  const [message, setMessage] = useState<{ text: string; type: 'error' | 'info' | '' }>({
    text: '',
    type: ''
  });

  // Senha Master sincronizada em tempo real com Firestore e cache local
  const [masterPin, setMasterPin] = useState<string>(() => {
    try {
      const salvo = typeof window !== 'undefined' ? localStorage.getItem('hubwash_master_pin') : null;
      if (salvo && salvo.trim().length === 6) return salvo.trim();
    } catch {}
    return PIN_MASTER_PADRAO;
  });

  // Lista de lava-jatos cadastrados sincronizada em tempo real
  const [unidadesCadastradas, setUnidadesCadastradas] = useState<any[]>(() => {
    try {
      const salvos = localStorage.getItem('hubwash_lava_jatos');
      if (salvos) {
        const lista = JSON.parse(salvos);
        if (Array.isArray(lista) && lista.length > 0) {
          const limpos = lista.filter(
            (u: any) => u && u.id !== 'alef-jato' && !String(u.nomeFantasia || '').toLowerCase().includes('alef')
          );
          try {
            localStorage.setItem('hubwash_lava_jatos', JSON.stringify(limpos));
          } catch {}
          if (limpos.length > 0) return limpos;
        }
      }
    } catch {}
    return [
      {
        id: 'pitstop',
        nomeFantasia: 'Pit Stop Lava Jato',
        senhaProvisoria: 'pit123',
        statusPlano: 'ativo'
      }
    ];
  });

  // Listener em tempo real da Senha Master (configuracoes/seguranca)
  useEffect(() => {
    if (!db) return;
    try {
      const unsubPin = onSnapshot(
        doc(db, 'configuracoes', 'seguranca'),
        (snap: any) => {
          if (snap.exists()) {
            const dados = snap.data();
            if (dados?.masterPin) {
              const pinNuvem = String(dados.masterPin).trim();
              if (pinNuvem.length === 6) {
                setMasterPin(pinNuvem);
                try {
                  localStorage.setItem('hubwash_master_pin', pinNuvem);
                } catch {}
              }
            }
          }
        },
        (err: any) => {
          console.warn('Ouvinte PIN Master (OTP):', err);
        }
      );
      return () => unsubPin();
    } catch {}
  }, []);

  // Listener em tempo real das unidades (Firestore + fallback servidor)
  useEffect(() => {
    let unsubUnidades: (() => void) | null = null;

    if (db) {
      try {
        unsubUnidades = onSnapshot(
          collection(db, 'unidades'),
          (snap: any) => {
            if (!snap.empty) {
              const doFirestore: any[] = [];
              snap.forEach((docSnap: any) => {
                const dados = docSnap.data();
                if (docSnap.id === 'alef-jato' || String(dados?.nomeFantasia || '').toLowerCase().includes('alef')) {
                  return;
                }
                doFirestore.push({ id: docSnap.id, ...dados });
              });
              if (doFirestore.length > 0) {
                setUnidadesCadastradas(doFirestore);
                try {
                  localStorage.setItem('hubwash_lava_jatos', JSON.stringify(doFirestore));
                } catch {}
              }
            }
          },
          (err: any) => {
            console.warn('Ouvinte unidades (OTP):', err);
          }
        );
      } catch {}
    }

    buscarUnidadesServidor()
      .then((doServidor) => {
        if (Array.isArray(doServidor) && doServidor.length > 0) {
          setUnidadesCadastradas((prev) => (prev.length > 0 ? prev : doServidor));
        }
      })
      .catch(() => {});

    return () => {
      if (unsubUnidades) unsubUnidades();
    };
  }, []);

  useEffect(() => {
    setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 80);
  }, []);

  const limparCamposOtp = () => {
    setDigits(['', '', '', '', '', '']);
    setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 50);
  };

  const autenticarCodigoOtp = async (codigoDigitado: string) => {
    const codigo = codigoDigitado.trim();
    if (codigo.length !== 6 || validando) return;

    setValidando(true);
    setMessage({ text: '', type: '' });

    try {
      // 1. Verifica Senha Master atual (local + nuvem)
      let pinMasterAtivo = masterPin;
      if (db) {
        try {
          const snapPin = await onSnapshotPromiseOnce(doc(db, 'configuracoes', 'seguranca'));
          if (snapPin?.exists()) {
            const d = snapPin.data();
            if (d?.masterPin && String(d.masterPin).trim().length === 6) {
              pinMasterAtivo = String(d.masterPin).trim();
              setMasterPin(pinMasterAtivo);
              try {
                localStorage.setItem('hubwash_master_pin', pinMasterAtivo);
              } catch {}
            }
          }
        } catch {}
      }

      if (codigo === pinMasterAtivo) {
        const masterSessao: UsuarioSistema = {
          uid: 'otp-master',
          email: 'master@hubwash.app',
          nome: 'Admin Geral',
          role: 'master',
          unidadeId: 'master',
          unidadeNome: 'HubWash Master',
          unidadesPermitidas: ['*'],
          ativo: true,
          statusAprovacao: 'aprovado'
        };

        try {
          localStorage.setItem(
            'hubwash_operador_sessao',
            JSON.stringify({
              ...masterSessao,
              authMode: 'otp',
              timestamp: Date.now()
            })
          );
        } catch {}

        setUnidadeDestinoMsg('Painel do Administrador Geral');
        setIsSuccess(true);
        setTimeout(() => {
          onSuccess('master', 'HubWash Master', undefined, masterSessao);
        }, 450);
        return;
      }

      // 2. Verifica unidades (Lava-Jatos) já carregadas e consulta Firestore caso necessário
      let listaUnidades = unidadesCadastradas;
      let unidadeEncontrada = listaUnidades.find(
        (u) => String(u?.senhaProvisoria || '').trim() === codigo
      );

      if (!unidadeEncontrada && db) {
        try {
          const snapLista = await getDocs(collection(db, 'unidades'));
          const atualizadas: any[] = [];
          snapLista.forEach((docSnap: any) => {
            atualizadas.push({ id: docSnap.id, ...docSnap.data() });
          });
          if (atualizadas.length > 0) {
            listaUnidades = atualizadas;
            setUnidadesCadastradas(atualizadas);
            try {
              localStorage.setItem('hubwash_lava_jatos', JSON.stringify(atualizadas));
            } catch {}
            unidadeEncontrada = atualizadas.find(
              (u) => String(u?.senhaProvisoria || '').trim() === codigo
            );
          }
        } catch {}
      }

      if (unidadeEncontrada) {
        // Verifica se a unidade foi bloqueada pelo Admin Geral
        if (unidadeEncontrada.statusPlano === 'bloqueado') {
          setMessage({
            text: `Acesso bloqueado para "${unidadeEncontrada.nomeFantasia}". Solicite a liberação ao Administrador Geral.`,
            type: 'error'
          });
          limparCamposOtp();
          return;
        }

        const nomeUnidade = unidadeEncontrada.nomeFantasia || 'Lava-Jato';
        const operadorSessao: UsuarioSistema = {
          uid: `otp-${unidadeEncontrada.id}`,
          email: '',
          nome: unidadeEncontrada.nomeProprietario || nomeUnidade,
          role: 'lavajato',
          unidadeId: unidadeEncontrada.id,
          unidadeNome: nomeUnidade,
          unidadesPermitidas: [unidadeEncontrada.id],
          ativo: true,
          statusAprovacao: 'aprovado'
        };

        try {
          localStorage.setItem(
            'hubwash_operador_sessao',
            JSON.stringify({
              ...operadorSessao,
              authMode: 'otp',
              timestamp: Date.now()
            })
          );
        } catch {}

        setUnidadeDestinoMsg(nomeUnidade);
        setIsSuccess(true);
        setTimeout(() => {
          onSuccess('lavajato', nomeUnidade, undefined, operadorSessao);
        }, 450);
        return;
      }

      // 3. MODO INTELIGENTE CLIENTE: Verifica se o código pertence a um Cliente cadastrado via QR Code
      let clienteEncontrado: any = null;

      try {
        const salvosClientes = localStorage.getItem('hubwash_banco_clientes');
        if (salvosClientes) {
          const parsedClientes = JSON.parse(salvosClientes);
          if (Array.isArray(parsedClientes)) {
            clienteEncontrado = parsedClientes.find(
              (c: any) => String(c?.senhaAcesso || '').trim() === codigo
            );
          }
        }
      } catch {}

      if (db) {
        try {
          const snapCli = await getDocs(
            query(collection(db, 'clientes'), where('senhaAcesso', '==', codigo))
          );
          if (!snapCli.empty) {
            clienteEncontrado = { id: snapCli.docs[0].id, ...snapCli.docs[0].data() };
          }
        } catch {}

        if (!clienteEncontrado) {
          try {
            const snapTodosCli = await getDocs(collection(db, 'clientes'));
            snapTodosCli.forEach((docSnap: any) => {
              if (!clienteEncontrado) {
                const d = docSnap.data();
                if (String(d?.senhaAcesso || '').trim() === codigo) {
                  clienteEncontrado = { id: docSnap.id, ...d };
                }
              }
            });
          } catch {}
        }
      }

      if (clienteEncontrado) {
        const unidadeIdCli = String(
          clienteEncontrado.unidadeVinculadaId ||
            clienteEncontrado.unidadeId ||
            clienteEncontrado.unidadeSlug ||
            'pitstop'
        )
          .toLowerCase()
          .trim();

        const unidadeDoCliente = listaUnidades.find(
          (u) =>
            String(u?.id || '').toLowerCase().trim() === unidadeIdCli ||
            String(u?.nomeFantasia || '').toLowerCase().trim() ===
              String(clienteEncontrado.unidadeNome || '').toLowerCase().trim()
        );

        const nomeUnidadeCliente =
          unidadeDoCliente?.nomeFantasia ||
          clienteEncontrado.unidadeNome ||
          'Pit Stop Lava Jato';
        const idUnidadeFinal = unidadeDoCliente?.id || unidadeIdCli || 'pitstop';

        const clienteSessaoFormatado = {
          nome: clienteEncontrado.nome || 'Cliente',
          email: clienteEncontrado.email || '',
          senhaAcesso: String(clienteEncontrado.senhaAcesso || codigo).trim(),
          unidadeVinculadaId: idUnidadeFinal,
          contato: clienteEncontrado.contato || clienteEncontrado.telefone || '(11) 99999-0000',
          cep: clienteEncontrado.cep || '01001-000',
          cidade: clienteEncontrado.cidade || 'São Paulo',
          bairro: clienteEncontrado.bairro || 'Centro',
          estado: clienteEncontrado.estado || 'SP',
          tipoVeiculo: clienteEncontrado.tipoVeiculo === 'moto' ? 'moto' : 'carro',
          marca: clienteEncontrado.marca || 'Marca',
          modelo: clienteEncontrado.modelo || clienteEncontrado.veiculoPrincipal || 'Veículo',
          ano: clienteEncontrado.ano || '2023',
          placa: clienteEncontrado.placa || '',
          cor: clienteEncontrado.cor || 'Prata',
          pontosFidelidade:
            typeof clienteEncontrado.pontosFidelidade === 'number'
              ? clienteEncontrado.pontosFidelidade
              : typeof clienteEncontrado.pontos === 'number'
              ? clienteEncontrado.pontos
              : 0,
          brindeSolicitado: Boolean(clienteEncontrado.brindeSolicitado)
        };

        try {
          localStorage.setItem('hubwash_inquilino_preferido', idUnidadeFinal);
          localStorage.setItem('hubwash_cliente_sessao', JSON.stringify(clienteSessaoFormatado));
        } catch {}

        setUnidadeDestinoMsg(`${clienteSessaoFormatado.nome} • ${nomeUnidadeCliente}`);
        setIsSuccess(true);
        setTimeout(() => {
          onSuccess('cliente', nomeUnidadeCliente, 'home');
        }, 450);
        return;
      }

      setMessage({
        text: 'Código OTP não encontrado! Confira seu código de 6 caracteres e tente novamente.',
        type: 'error'
      });
      limparCamposOtp();
    } finally {
      setValidando(false);
    }
  };

  const handleDigitChange = (index: number, value: string) => {
    const cleanVal = value.replace(/\s+/g, '');
    if (!cleanVal) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    // Suporte a preenchimento/colagem rápida
    if (cleanVal.length > 1) {
      const chars = cleanVal.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((c, idx) => {
        next[idx] = c;
      });
      setDigits(next);
      setMessage({ text: '', type: '' });

      if (chars.length === 6) {
        inputRefs.current[5]?.focus();
        autenticarCodigoOtp(next.join(''));
      } else {
        inputRefs.current[Math.min(chars.length, 5)]?.focus();
      }
      return;
    }

    const next = [...digits];
    next[index] = cleanVal;
    setDigits(next);
    setMessage({ text: '', type: '' });

    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    } else if (next.every((d) => d.length === 1)) {
      autenticarCodigoOtp(next.join(''));
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        const next = [...digits];
        next[index - 1] = '';
        setDigits(next);
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    } else if (e.key === 'Enter') {
      const codigo = digits.join('');
      if (codigo.length === 6) {
        autenticarCodigoOtp(codigo);
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\s+/g, '').slice(0, 6);
    if (!pasted) return;

    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setDigits(next);
    setMessage({ text: '', type: '' });

    if (pasted.length === 6) {
      inputRefs.current[5]?.focus();
      autenticarCodigoOtp(next.join(''));
    } else {
      inputRefs.current[Math.min(pasted.length, 5)]?.focus();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const codigo = digits.join('');
    if (codigo.length < 6) {
      setMessage({
        text: 'Digite os 6 caracteres do seu código OTP de acesso.',
        type: 'info'
      });
      return;
    }
    autenticarCodigoOtp(codigo);
  };

  const codigoCompleto = digits.join('').length === 6;

  return (
    <div className="otp-wrapper">
      <div className="otp-card">
        {isSuccess ? (
          <div className="success-screen" id="successScreen">
            <div className="success-icon">✓</div>
            <h2>Acesso Autorizado</h2>
            <p>
              {unidadeDestinoMsg ? `Bem-vindo: ${unidadeDestinoMsg}!` : 'Código OTP validado com sucesso!'}
              <br />
              Abrindo seu painel...
            </p>
          </div>
        ) : (
          <div id="otpForm" className="space-y-4">
            <div className="flex justify-center mb-2">
              <img
                src="/logo.png"
                alt="Logo HubWash"
                onError={(e) => {
                  const target = e.currentTarget;
                  if (target.src.endsWith('/logo.png')) {
                    target.src = '/pwa-512x512.png';
                  } else if (target.src.endsWith('/pwa-512x512.png')) {
                    target.src = '/hubwash.png';
                  } else {
                    target.style.display = 'none';
                  }
                }}
                className="h-14 w-auto max-w-[200px] object-contain drop-shadow-md"
              />
            </div>

            <div>
              <h1>Terminal OTP</h1>
              <p className="description flex items-center justify-center gap-1.5 !mb-2">
                <ShieldCheck size={14} className="text-emerald-400" />
                <span>Autenticação segura • Modo Inteligente</span>
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                Digite seu código de 6 dígitos para acessar como{' '}
                <strong className="text-slate-200">Admin Geral</strong>,{' '}
                <strong className="text-cyan-300">Lava-Jato</strong> ou{' '}
                <strong className="text-emerald-300">Cliente</strong>.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 pt-1">
              <div className="otp-inputs">
                {digits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      inputRefs.current[index] = el;
                    }}
                    type="password"
                    inputMode="text"
                    autoComplete="off"
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleDigitChange(index, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(index, e)}
                    onPaste={handlePaste}
                    aria-label={`Caractere OTP ${index + 1}`}
                    className={`otp-input ${digit ? 'filled' : ''}`}
                  />
                ))}
              </div>

              <button
                className="verify-btn flex items-center justify-center gap-2"
                id="verifyBtn"
                type="submit"
                disabled={!codigoCompleto || validando}
              >
                <KeyRound size={16} />
                <span>{validando ? 'Validando Código...' : 'Acessar Painel'}</span>
              </button>
            </form>

            {message.text && (
              <div
                className={`message ${message.type === 'error' ? 'error' : 'info'}`}
                id="message"
              >
                {message.text}
              </div>
            )}

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 pt-1">
              <Lock size={11} />
              <span>Identificação automática de perfil e unidade pelo código OTP</span>
            </div>

            <div className="pt-4 border-t border-slate-800 space-y-2 text-center">
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem('hubwash_inquilino_preferido');
                    localStorage.removeItem('hubwash_cliente_sessao');
                  } catch {}
                  onSuccess('cliente', '', 'login');
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 font-bold text-xs uppercase tracking-wider transition cursor-pointer flex items-center justify-center gap-2"
              >
                <LogIn size={16} />
                <span>Sou Cliente! Acessar</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Helper leve para leitura pontual sem travar o login se offline
function onSnapshotPromiseOnce(docRef: any): Promise<any> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, 1200);

    try {
      const unsub = onSnapshot(
        docRef,
        (snap: any) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            unsub();
            resolve(snap);
          }
        },
        () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            unsub();
            resolve(null);
          }
        }
      );
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}
