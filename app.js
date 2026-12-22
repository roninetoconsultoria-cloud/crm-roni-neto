(function () {
  "use strict";

  var cfg = window.CRM_CONFIG;
  var sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);
  var $ = function (id) { return document.getElementById(id); };

  var ETAPAS = [
    "Novo Lead", "Contato Realizado", "Cliente Qualificado", "Visita ao Imóvel",
    "Proposta / Negociação", "Documentação / Fechamento", "Ganho", "Perdido"
  ];

  // Campos do cartão. quadro = aparece no cartão do funil.
  var CAMPOS = [
    { k: "tipo_imovel", l: "Tipo de imóvel", quadro: true, opts: ["Apartamento", "Cobertura", "Área Privativa", "Casa", "Casa em condomínio", "Lote / Terreno", "Área para incorporação", "Galpão / Logística", "Loja / Ponto comercial", "Sala comercial", "Prédio comercial", "Sítio / Chácara", "Outros"] },
    { k: "temperatura", l: "Temperatura", quadro: true, opts: ["Frio", "Morno", "Quente"] },
    { k: "canal", l: "Canal", quadro: true, opts: ["WhatsApp", "Tráfego pago", "Instagram", "Google Ads", "Site", "Portais imobiliários", "Indicação", "Prospecção ativa"] },
    { k: "origem_imovel", l: "Origem do imóvel", opts: ["Imóvel próprio", "Construtora / lançamento", "Outra imobiliária (parceria)"] },
    { k: "campanha", l: "Campanha / anúncio" },
    { k: "perfil_cliente", l: "Perfil do cliente", opts: ["Comprador para moradia", "Investidor", "Proprietário vendedor", "Incorporador / Construtora", "Locatário", "Proprietário locador"] },
    { k: "finalidade", l: "Finalidade", opts: ["Compra para moradia", "Compra para investimento", "Venda de imóvel próprio", "Locação residencial", "Locação comercial", "Venda para incorporação", "Aquisição comercial"] },
    { k: "prazo", l: "Prazo", opts: ["Imediato — até 30 dias", "De 1 a 3 meses", "De 3 a 6 meses", "De 6 a 12 meses", "Acima de 12 meses", "Sem prazo definido"] },
    { k: "quartos", l: "Quartos", opts: ["Studio", "1 quarto+", "2 quartos+", "3 quartos+", "4 quartos+", "Indiferente", "Não se aplica"] },
    { k: "suites", l: "Suítes", opts: ["Nenhuma suíte", "1 suíte", "2 suítes", "3 suítes", "4 suítes ou mais", "Indiferente", "Não se aplica"] },
    { k: "vagas", l: "Vagas", opts: ["Sem vaga", "1 vaga", "2 vagas", "3 vagas", "4 vagas", "5 vagas ou mais", "Indiferente", "Não se aplica"] },
    { k: "elevador", l: "Elevador", opts: ["Sim", "Não", "Indiferente"] },
    { k: "cidade", l: "Cidade" },
    { k: "bairro", l: "Bairro" },
    { k: "tipo_comissao", l: "Tipo de comissão" }
  ];
  var MOTIVOS_PERDA = ["Preço acima do esperado", "Comprou outro imóvel", "Financiamento não aprovado", "Desistiu da compra", "Sem retorno / sumiu", "Localização não agradou", "Fechou com outro corretor", "Outro motivo"];

  var negocios = [];
  var atividades = [];
  var contatos = [];
  var viewAtual = "negocios";
  var abaAtiv = "pendentes";
  var periodo = 30;
  var editando = null; // negócio em edição (ou null para novo)
  var modoCadastro = false;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function brl(n) { return Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
  function num(s) {
    if (s == null || String(s).trim() === "") return 0;
    var t = String(s).trim().replace(/[^\d,.-]/g, "");
    if (t.indexOf(",") > -1) t = t.replace(/\./g, "").replace(",", ".");
    var n = parseFloat(t);
    return isNaN(n) ? 0 : n;
  }
  function statusDaEtapa(e) { return e === "Ganho" ? "ganho" : e === "Perdido" ? "perdido" : "aberto"; }
  function setMsg(el, txt, ok) { el.textContent = txt || ""; el.className = "msg" + (ok ? " ok" : ""); }

  /* ---------- LOGIN ---------- */
  function mostrarLogin() { $("tela-app").hidden = true; $("tela-login").hidden = false; }
  function mostrarApp(user) {
    $("tela-login").hidden = true; $("tela-app").hidden = false;
    $("usuario").textContent = user.email || "";
    carregar();
  }

  $("btn-trocar").addEventListener("click", function () {
    modoCadastro = !modoCadastro;
    $("btn-entrar").textContent = modoCadastro ? "Criar conta" : "Entrar";
    $("btn-trocar").textContent = modoCadastro ? "Já tenho conta — entrar" : "Não tenho conta — criar conta";
    $("login-senha").autocomplete = modoCadastro ? "new-password" : "current-password";
    setMsg($("login-msg"), "");
  });

  $("form-login").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var email = $("login-email").value.trim();
    var senha = $("login-senha").value;
    var msg = $("login-msg");
    if (!email || senha.length < 6) { setMsg(msg, "Informe o e-mail e uma senha de pelo menos 6 caracteres."); return; }
    $("btn-entrar").disabled = true;
    setMsg(msg, "");
    try {
      if (modoCadastro) {
        var r = await sb.auth.signUp({ email: email, password: senha });
        if (r.error) throw r.error;
        if (!r.data.session) setMsg(msg, "Conta criada. Confirme seu e-mail (veja a caixa de entrada e o spam) e depois entre.", true);
      } else {
        var l = await sb.auth.signInWithPassword({ email: email, password: senha });
        if (l.error) throw l.error;
      }
    } catch (e) {
      var m = e && e.message ? e.message : "Erro inesperado.";
      if (/Invalid login/i.test(m)) m = "E-mail ou senha incorretos.";
      else if (/already registered/i.test(m)) m = "Este e-mail já tem conta. Use \"Entrar\".";
      else if (/not confirmed/i.test(m)) m = "Confirme seu e-mail antes de entrar.";
      setMsg(msg, m);
    } finally { $("btn-entrar").disabled = false; }
  });

  $("btn-sair").addEventListener("click", function () { sb.auth.signOut(); });

  sb.auth.onAuthStateChange(function (_ev, session) {
    if (session && session.user) mostrarApp(session.user); else mostrarLogin();
  });

  /* ---------- DADOS ---------- */
  async function carregar() {
    var r = await sb.from("negocios")
      .select("*, contato:contatos(id,nome,telefone,email)")
      .order("criado_em", { ascending: false });
    if (r.error) { aviso("Não foi possível carregar os negócios: " + r.error.message); return; }
    aviso("");
    negocios = r.data || [];
    var a = await sb.from("atividades")
      .select("*, negocio:negocios(id,titulo,contato:contatos(nome))")
      .order("vencimento", { ascending: true, nullsFirst: false });
    if (a.error) aviso("Não foi possível carregar as atividades: " + a.error.message);
    atividades = a.data || [];
    var c = await sb.from("contatos").select("*, negocios(id)").order("nome");
    if (c.error) aviso("Não foi possível carregar os contatos: " + c.error.message);
    contatos = c.data || [];
    renderView();
  }
  function aviso(t) { var a = $("aviso"); a.textContent = t; a.hidden = !t; }

  /* ---------- QUADRO ---------- */
  function desenhar() {
    var q = $("busca").value.trim().toLowerCase();
    var qd = $("quadro");
    var html = "";
    ETAPAS.forEach(function (et) {
      var lista = negocios.filter(function (n) {
        if (n.etapa !== et) return false;
        if (!q) return true;
        var c = n.contato || {};
        return (n.titulo + " " + (c.nome || "") + " " + (c.telefone || "")).toLowerCase().indexOf(q) > -1;
      });
      var total = lista.reduce(function (s, n) { return s + Number(n.valor || 0); }, 0);
      var cls = et === "Ganho" ? " ganho" : et === "Perdido" ? " perdido" : "";
      html += '<div class="coluna' + cls + '" data-etapa="' + esc(et) + '"><h3><span>' + esc(et) + ' <small>' + lista.length + '</small></span><small>' + brl(total) + '</small></h3>';
      lista.forEach(function (n) { html += cartao(n); });
      html += "</div>";
    });
    qd.innerHTML = html;
  }

  function cartao(n) {
    var c = n.contato || {}, cp = n.campos || {};
    var t = '<div class="cartao" draggable="true" data-id="' + esc(n.id) + '"><b>' + esc(c.nome || n.titulo) + "</b>";
    if (c.nome && n.titulo && n.titulo !== c.nome) t += '<div class="linha">' + esc(n.titulo) + "</div>";
    if (c.telefone) t += '<div class="linha">' + esc(c.telefone) + "</div>";
    if (Number(n.valor) > 0) t += '<div class="linha">' + brl(n.valor) + "</div>";
    CAMPOS.forEach(function (f) {
      if (f.quadro && cp[f.k]) {
        var extra = f.k === "temperatura" ? " " + String(cp[f.k]).toLowerCase() : "";
        t += '<span class="tag' + esc(extra) + '">' + esc(cp[f.k]) + "</span>";
      }
    });
    if (n.etapa === "Perdido" && n.motivo_perda) t += '<div class="linha">Motivo: ' + esc(n.motivo_perda) + "</div>";
    return t + "</div>";
  }

  $("busca").addEventListener("input", renderView);

  // arrastar e soltar
  var arrastando = null;
  $("quadro").addEventListener("dragstart", function (e) {
    var c = e.target.closest(".cartao"); if (!c) return;
    arrastando = c.dataset.id; e.dataTransfer.effectAllowed = "move";
    try { e.dataTransfer.setData("text/plain", arrastando); } catch (x) { /* ignora */ }
  });
  $("quadro").addEventListener("dragover", function (e) {
    var col = e.target.closest(".coluna"); if (!col || !arrastando) return;
    e.preventDefault(); col.classList.add("sobre");
  });
  $("quadro").addEventListener("dragleave", function (e) {
    var col = e.target.closest(".coluna"); if (col) col.classList.remove("sobre");
  });
  $("quadro").addEventListener("drop", function (e) {
    var col = e.target.closest(".coluna"); if (!col || !arrastando) return;
    e.preventDefault(); col.classList.remove("sobre");
    var id = arrastando; arrastando = null;
    mover(id, col.dataset.etapa);
  });
  $("quadro").addEventListener("dragend", function () { arrastando = null; document.querySelectorAll(".sobre").forEach(function (c) { c.classList.remove("sobre"); }); });

  $("quadro").addEventListener("click", function (e) {
    var c = e.target.closest(".cartao"); if (!c) return;
    var n = negocios.find(function (x) { return x.id === c.dataset.id; });
    if (n) abrirModal(n);
  });

  async function mover(id, etapa, motivo) {
    var n = negocios.find(function (x) { return x.id === id; });
    if (!n || n.etapa === etapa) return;
    if (etapa === "Perdido" && motivo === undefined) { abrirModal(n, "Perdido"); return; }
    var antes = { etapa: n.etapa, status: n.status, motivo_perda: n.motivo_perda };
    n.etapa = etapa; n.status = statusDaEtapa(etapa);
    n.motivo_perda = etapa === "Perdido" ? (motivo || null) : null;
    desenhar();
    var r = await sb.from("negocios").update({ etapa: n.etapa, status: n.status, motivo_perda: n.motivo_perda }).eq("id", id);
    if (r.error) { Object.assign(n, antes); desenhar(); aviso("Não foi possível mover o cartão: " + r.error.message); }
  }

  /* ---------- MODAL ---------- */
  function opcoes(lista, atual) {
    return '<option value=""></option>' + lista.map(function (o) {
      return '<option' + (o === atual ? " selected" : "") + ">" + esc(o) + "</option>";
    }).join("");
  }

  function abrirModal(n, forcarEtapa) {
    editando = n || null;
    var c = (n && n.contato) || {}, cp = (n && n.campos) || {};
    $("modal-titulo").textContent = n ? "Editar negócio" : "Novo negócio";
    $("f-nome").value = c.nome || "";
    $("f-telefone").value = c.telefone || "";
    $("f-email").value = c.email || "";
    $("f-titulo").value = n ? (n.titulo || "") : "";
    $("f-valor").value = n && Number(n.valor) > 0 ? String(n.valor).replace(".", ",") : "";
    $("f-etapa").innerHTML = ETAPAS.map(function (e) {
      var sel = (forcarEtapa || (n ? n.etapa : ETAPAS[0])) === e ? " selected" : "";
      return "<option" + sel + ">" + esc(e) + "</option>";
    }).join("");
    $("f-obs").value = cp.observacao || "";
    var h = "";
    CAMPOS.forEach(function (f) {
      if (f.opts) h += '<label>' + esc(f.l) + '<select data-campo="' + f.k + '">' + opcoes(f.opts, cp[f.k]) + "</select></label>";
      else h += '<label>' + esc(f.l) + '<input data-campo="' + f.k + '" value="' + esc(cp[f.k] || "") + '"></label>';
    });
    h += '<label data-motivo style="display:none">Motivo da perda<select id="f-motivo">' + opcoes(MOTIVOS_PERDA, n && n.motivo_perda) + "</select></label>";
    $("campos-extras").innerHTML = h;
    atualizarMotivo();
    setMsg($("modal-msg"), "");
    $("modal").showModal();
    $("f-nome").focus();
  }
  function atualizarMotivo() {
    var l = $("campos-extras").querySelector("[data-motivo]");
    if (l) l.style.display = $("f-etapa").value === "Perdido" ? "block" : "none";
  }
  $("f-etapa").addEventListener("change", atualizarMotivo);
  $("btn-novo").addEventListener("click", function () {
    if (viewAtual === "atividades") abrirAtiv();
    else if (viewAtual === "contatos") abrirContato(null);
    else abrirModal(null);
  });
  $("btn-cancelar").addEventListener("click", function () { $("modal").close(); });

  $("form-negocio").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var msg = $("modal-msg");
    var nome = $("f-nome").value.trim();
    if (!nome) { setMsg(msg, "Informe o nome do contato."); return; }
    var campos = {};
    $("campos-extras").querySelectorAll("[data-campo]").forEach(function (el) {
      if (el.value.trim()) campos[el.dataset.campo] = el.value.trim();
    });
    if ($("f-obs").value.trim()) campos.observacao = $("f-obs").value.trim();
    var etapa = $("f-etapa").value;
    var motivoEl = $("f-motivo");
    var motivo = etapa === "Perdido" && motivoEl && motivoEl.value ? motivoEl.value : null;
    var contato = { nome: nome, telefone: $("f-telefone").value.trim() || null, email: $("f-email").value.trim() || null };
    var neg = {
      titulo: $("f-titulo").value.trim() || nome,
      etapa: etapa, status: statusDaEtapa(etapa),
      valor: num($("f-valor").value), campos: campos, motivo_perda: motivo
    };
    $("btn-salvar").disabled = true; setMsg(msg, "");
    try {
      if (editando) {
        if (editando.contato_id) {
          var u = await sb.from("contatos").update(contato).eq("id", editando.contato_id);
          if (u.error) throw u.error;
        } else {
          var cn = await sb.from("contatos").insert(contato).select("id").single();
          if (cn.error) throw cn.error;
          neg.contato_id = cn.data.id;
        }
        var up = await sb.from("negocios").update(neg).eq("id", editando.id);
        if (up.error) throw up.error;
      } else {
        var ct = await sb.from("contatos").insert(contato).select("id").single();
        if (ct.error) throw ct.error;
        neg.contato_id = ct.data.id;
        var ins = await sb.from("negocios").insert(neg);
        if (ins.error) throw ins.error;
      }
      $("modal").close();
      await carregar();
    } catch (e) {
      setMsg(msg, "Não foi possível salvar: " + (e.message || e));
    } finally { $("btn-salvar").disabled = false; }
  });

  /* ---------- MENU E TELAS ---------- */
  var TITULOS = { negocios: "Negócios", atividades: "Atividades", contatos: "Contatos", insights: "Insights", marketing: "Marketing", financeiro: "Financeiro", contratos: "Contratos", avaliacao: "Avaliação", busca: "Busca de imóveis" };
  var IMPLEMENTADAS = { negocios: 1, atividades: 1, contatos: 1, insights: 1 };

  function irPara(v) {
    viewAtual = v;
    $("menu").classList.remove("aberto");
    renderView();
  }
  $("menu").addEventListener("click", function (e) {
    var b = e.target.closest(".item"); if (b) irPara(b.dataset.view);
  });
  $("btn-menu").addEventListener("click", function () { $("menu").classList.toggle("aberto"); });

  function renderView() {
    document.querySelectorAll(".item").forEach(function (b) { b.classList.toggle("ativo", b.dataset.view === viewAtual); });
    ["negocios", "atividades", "contatos", "insights", "breve"].forEach(function (v) {
      var alvo = IMPLEMENTADAS[viewAtual] ? viewAtual : "breve";
      $("v-" + v).hidden = v !== alvo;
    });
    $("titulo-view").textContent = TITULOS[viewAtual];
    var bn = $("btn-novo");
    bn.hidden = !(viewAtual === "negocios" || viewAtual === "atividades" || viewAtual === "contatos");
    bn.textContent = viewAtual === "atividades" ? "+ Nova atividade" : viewAtual === "contatos" ? "+ Novo contato" : "+ Novo negócio";
    $("busca").hidden = !(viewAtual === "negocios" || viewAtual === "contatos");
    atualizarBadge();
    if (viewAtual === "negocios") desenhar();
    else if (viewAtual === "atividades") desenharAtividades();
    else if (viewAtual === "contatos") desenharContatos();
    else if (viewAtual === "insights") desenharInsights();
    else desenharBreve();
  }

  function desenharBreve() {
    $("v-breve").innerHTML = '<div class="breve"><h2>' + esc(TITULOS[viewAtual]) + '</h2><p>Esta tela ainda está em construção. Os dados dos seus negócios, atividades e contatos já estão disponíveis nas outras telas.</p></div>';
  }

  function fimDeHoje() { var d = new Date(); d.setHours(23, 59, 59, 999); return d; }
  function atualizarBadge() {
    var lim = fimDeHoje();
    var n = atividades.filter(function (a) { return !a.concluida && a.vencimento && new Date(a.vencimento) <= lim; }).length;
    var b = $("badge-atividades"); b.textContent = n; b.hidden = !n;
  }
  function dataBr(iso) {
    if (!iso) return "Sem data";
    return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function linkWpp(tel) {
    var d = String(tel || "").replace(/\D/g, "");
    if (d.length < 10) return "";
    if (d.length <= 11) d = "55" + d;
    return "https://wa.me/" + d;
  }

  /* ---------- ATIVIDADES ---------- */
  function desenharAtividades() {
    var agora = new Date(), lim = fimDeHoje();
    var grupos = {
      pendentes: atividades.filter(function (a) { return !a.concluida; }),
      atrasadas: atividades.filter(function (a) { return !a.concluida && a.vencimento && new Date(a.vencimento) < agora; }),
      hoje: atividades.filter(function (a) { return !a.concluida && a.vencimento && new Date(a.vencimento) <= lim && new Date(a.vencimento) >= new Date(new Date().setHours(0, 0, 0, 0)); }),
      concluidas: atividades.filter(function (a) { return a.concluida; })
    };
    var abas = [["pendentes", "Pendentes"], ["atrasadas", "Atrasadas"], ["hoje", "Hoje"], ["concluidas", "Concluídas"]];
    var h = '<div class="titulo-sec"><div class="abas">' + abas.map(function (x) {
      return '<button class="aba' + (abaAtiv === x[0] ? " ativa" : "") + '" data-aba="' + x[0] + '">' + x[1] + " (" + grupos[x[0]].length + ")</button>";
    }).join("") + "</div></div>";
    var lista = grupos[abaAtiv].slice();
    if (abaAtiv === "concluidas") lista.reverse();
    if (!lista.length) h += '<div class="lista"><div class="vazio">Nada por aqui.</div></div>';
    else {
      h += '<div class="lista">' + lista.map(function (a) {
        var atrasada = !a.concluida && a.vencimento && new Date(a.vencimento) < agora;
        var neg = a.negocio ? ((a.negocio.contato && a.negocio.contato.nome) || a.negocio.titulo) : "";
        return '<div class="linha-item' + (a.concluida ? " feita" : "") + '"><input type="checkbox" data-id="' + esc(a.id) + '"' + (a.concluida ? " checked" : "") + ' aria-label="Concluir">' +
          '<div class="corpo"><b>' + esc(a.titulo) + '</b><div class="sub2">' + esc(a.tipo || "") + (neg ? " · " + esc(neg) : "") + ' · <span class="' + (atrasada ? "atraso" : "") + '">' + esc(dataBr(a.vencimento)) + "</span></div>" +
          (a.descricao ? '<div class="sub2">' + esc(a.descricao).replace(/\n/g, "<br>") + "</div>" : "") + "</div></div>";
      }).join("") + "</div>";
    }
    $("v-atividades").innerHTML = h;
  }
  $("v-atividades").addEventListener("click", function (e) {
    var ab = e.target.closest("[data-aba]");
    if (ab) { abaAtiv = ab.dataset.aba; desenharAtividades(); }
  });
  $("v-atividades").addEventListener("change", async function (e) {
    var cb = e.target.closest("input[type=checkbox]"); if (!cb) return;
    var a = atividades.find(function (x) { return x.id === cb.dataset.id; }); if (!a) return;
    var antes = a.concluida; a.concluida = cb.checked;
    renderView();
    var r = await sb.from("atividades").update({ concluida: a.concluida }).eq("id", a.id);
    if (r.error) { a.concluida = antes; renderView(); aviso("Não foi possível atualizar a atividade: " + r.error.message); }
  });

  function abrirAtiv() {
    $("a-tipo").value = "Tarefa"; $("a-titulo").value = ""; $("a-desc").value = ""; $("a-quando").value = "";
    var ordenados = negocios.slice().sort(function (x, y) {
      return ((x.contato && x.contato.nome) || x.titulo).localeCompare((y.contato && y.contato.nome) || y.titulo, "pt-BR");
    });
    $("a-negocio").innerHTML = '<option value="">(sem negócio)</option>' + ordenados.map(function (n) {
      return '<option value="' + esc(n.id) + '">' + esc((n.contato && n.contato.nome) || n.titulo) + "</option>";
    }).join("");
    setMsg($("ativ-msg"), "");
    $("modal-ativ").showModal(); $("a-titulo").focus();
  }
  $("a-cancelar").addEventListener("click", function () { $("modal-ativ").close(); });
  $("form-ativ").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var t = $("a-titulo").value.trim();
    if (!t) { setMsg($("ativ-msg"), "Informe o título."); return; }
    var nid = $("a-negocio").value || null;
    var neg = nid ? negocios.find(function (x) { return x.id === nid; }) : null;
    var reg = {
      tipo: $("a-tipo").value, titulo: t, descricao: $("a-desc").value.trim() || null,
      vencimento: $("a-quando").value ? new Date($("a-quando").value).toISOString() : null,
      negocio_id: nid, contato_id: neg ? neg.contato_id : null
    };
    $("a-salvar").disabled = true;
    var r = await sb.from("atividades").insert(reg);
    $("a-salvar").disabled = false;
    if (r.error) { setMsg($("ativ-msg"), "Não foi possível salvar: " + r.error.message); return; }
    $("modal-ativ").close(); await carregar();
  });

  /* ---------- CONTATOS ---------- */
  var contatoEditando = null;
  function desenharContatos() {
    var q = $("busca").value.trim().toLowerCase();
    var lista = contatos.filter(function (c) {
      return !q || ((c.nome || "") + " " + (c.telefone || "") + " " + (c.email || "")).toLowerCase().indexOf(q) > -1;
    });
    var h = '<div class="titulo-sec"><h2>' + lista.length + " contato" + (lista.length === 1 ? "" : "s") + "</h2></div>";
    if (!lista.length) h += '<div class="lista"><div class="vazio">Nenhum contato encontrado.</div></div>';
    else h += '<div class="lista">' + lista.map(function (c) {
      var w = linkWpp(c.telefone), nn = (c.negocios || []).length;
      return '<div class="linha-item clicavel" data-id="' + esc(c.id) + '"><div class="corpo"><b>' + esc(c.nome) + '</b><div class="sub2">' +
        esc([c.telefone, c.email].filter(Boolean).join(" · ") || "Sem telefone ou e-mail") + (nn ? " · " + nn + " negócio" + (nn > 1 ? "s" : "") : "") + "</div></div>" +
        (w ? '<a class="wpp" href="' + esc(w) + '" target="_blank" rel="noopener" data-wpp>WhatsApp</a>' : "") + "</div>";
    }).join("") + "</div>";
    $("v-contatos").innerHTML = h;
  }
  $("v-contatos").addEventListener("click", function (e) {
    if (e.target.closest("[data-wpp]")) return;
    var l = e.target.closest(".linha-item"); if (!l) return;
    var c = contatos.find(function (x) { return x.id === l.dataset.id; });
    if (c) abrirContato(c);
  });
  function abrirContato(c) {
    contatoEditando = c;
    $("c-titulo").textContent = c ? "Editar contato" : "Novo contato";
    $("c-nome").value = c ? c.nome || "" : ""; $("c-telefone").value = c ? c.telefone || "" : "";
    $("c-email").value = c ? c.email || "" : ""; $("c-obs").value = c ? c.observacoes || "" : "";
    setMsg($("contato-msg"), "");
    $("modal-contato").showModal(); $("c-nome").focus();
  }
  $("c-cancelar").addEventListener("click", function () { $("modal-contato").close(); });
  $("form-contato").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var nome = $("c-nome").value.trim();
    if (!nome) { setMsg($("contato-msg"), "Informe o nome."); return; }
    var reg = { nome: nome, telefone: $("c-telefone").value.trim() || null, email: $("c-email").value.trim() || null, observacoes: $("c-obs").value.trim() || null };
    $("c-salvar").disabled = true;
    var r = contatoEditando ? await sb.from("contatos").update(reg).eq("id", contatoEditando.id) : await sb.from("contatos").insert(reg);
    $("c-salvar").disabled = false;
    if (r.error) { setMsg($("contato-msg"), "Não foi possível salvar: " + r.error.message); return; }
    $("modal-contato").close(); await carregar();
  });

  /* ---------- INSIGHTS ---------- */
  function contar(lista, fn) {
    var m = {};
    lista.forEach(function (n) { var k = fn(n); if (k) m[k] = (m[k] || 0) + 1; });
    return Object.keys(m).map(function (k) { return [k, m[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
  }
  function barras(pares, max, cls) {
    if (!pares.length) return '<div class="vazio">Sem dados no período.</div>';
    var mx = max || Math.max.apply(null, pares.map(function (p) { return p[1]; })) || 1;
    return pares.map(function (p) {
      var c = typeof cls === "function" ? cls(p[0]) : (cls || "");
      return '<div class="barra"><span class="nome" title="' + esc(p[0]) + '">' + esc(p[0]) + '</span><span class="trilho"><span class="preench ' + c + '" style="width:' + Math.max(2, Math.round(p[1] / mx * 100)) + '%"></span></span><b>' + p[1] + "</b></div>";
    }).join("");
  }
  function desenharInsights() {
    var corte = periodo ? Date.now() - periodo * 86400000 : 0;
    var L = negocios.filter(function (n) { return new Date(n.criado_em).getTime() >= corte; });
    var abertos = L.filter(function (n) { return n.status === "aberto"; });
    var ganhos = L.filter(function (n) { return n.status === "ganho"; });
    var perdidos = L.filter(function (n) { return n.status === "perdido"; });
    var com = function (n) { return Number((n.campos || {}).comissao) || 0; };
    var soma = function (l, f) { return l.reduce(function (s, n) { return s + f(n); }, 0); };
    var conv = L.length ? (ganhos.length / L.length * 100) : 0;
    var agora = new Date();
    var atrasadas = atividades.filter(function (a) { return !a.concluida && a.vencimento && new Date(a.vencimento) < agora; }).length;
    var ops = [[0, "Todo o período"], [7, "7 dias"], [30, "30 dias"], [90, "90 dias"]];
    var h = '<div class="titulo-sec"><div class="abas">' + ops.map(function (o) {
      return '<button class="aba' + (periodo === o[0] ? " ativa" : "") + '" data-periodo="' + o[0] + '">' + o[1] + "</button>";
    }).join("") + '</div><small style="color:var(--mut)">Leads criados no período selecionado</small></div>';
    h += '<div class="kpis">' +
      '<div class="kpi"><small>Leads no período</small><b>' + L.length + "</b></div>" +
      '<div class="kpi"><small>Em andamento</small><b>' + abertos.length + "</b></div>" +
      '<div class="kpi ok"><small>Negócios ganhos</small><b>' + ganhos.length + "</b></div>" +
      '<div class="kpi bad"><small>Negócios perdidos</small><b>' + perdidos.length + "</b></div>" +
      '<div class="kpi"><small>Conversão (ganhos ÷ leads)</small><b>' + conv.toFixed(1).replace(".", ",") + "%</b></div>" +
      '<div class="kpi"><small>Valor em negociação</small><b>' + brl(soma(abertos, function (n) { return Number(n.valor) || 0; })) + "</b></div>" +
      '<div class="kpi ok"><small>Comissão ganha</small><b>' + brl(soma(ganhos, com)) + "</b></div>" +
      '<div class="kpi"><small>Comissão prevista (em andamento)</small><b>' + brl(soma(abertos, com)) + "</b></div>" +
      '<div class="kpi' + (atrasadas ? " bad" : "") + '"><small>Atividades atrasadas</small><b>' + atrasadas + "</b></div></div>";
    var porEtapa = ETAPAS.map(function (e) { return [e, L.filter(function (n) { return n.etapa === e; }).length]; });
    var temp = contar(abertos, function (n) { return (n.campos || {}).temperatura; });
    var canal = contar(L, function (n) { return (n.campos || {}).canal; });
    var camp = contar(L, function (n) { return (n.campos || {}).campanha; }).slice(0, 6);
    var tipo = contar(L, function (n) { return (n.campos || {}).tipo_imovel; }).slice(0, 6);
    var motivos = contar(perdidos, function (n) { return n.motivo_perda; });
    var cor = function (k) { return k === "Ganho" ? "ganho" : k === "Perdido" ? "perdido" : ""; };
    h += '<div class="paineis">' +
      '<div class="painel"><h3>Funil por etapa</h3>' + barras(porEtapa, 0, cor) + "</div>" +
      '<div class="painel"><h3>Temperatura (em andamento)</h3>' + barras(temp) + "</div>" +
      '<div class="painel"><h3>Origem dos leads (canal)</h3>' + barras(canal) + "</div>" +
      '<div class="painel"><h3>Campanhas que mais trazem lead</h3>' + barras(camp) + "</div>" +
      '<div class="painel"><h3>Tipo de imóvel</h3>' + barras(tipo) + "</div>" +
      '<div class="painel"><h3>Motivos de perda</h3>' + (motivos.length ? barras(motivos, 0, "perdido") : '<div class="vazio">Nenhum motivo registrado.</div>') + "</div></div>";
    $("v-insights").innerHTML = h;
  }
  $("v-insights").addEventListener("click", function (e) {
    var p = e.target.closest("[data-periodo]");
    if (p) { periodo = Number(p.dataset.periodo); desenharInsights(); }
  });
})();