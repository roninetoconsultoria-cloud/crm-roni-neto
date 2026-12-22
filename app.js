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
    desenhar();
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

  $("busca").addEventListener("input", desenhar);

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
  $("btn-novo").addEventListener("click", function () { abrirModal(null); });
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
})();
