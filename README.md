# Front da Logística (Zeppel) — Equipe 4

Telas da Logística no visual da Zeppel, ligadas à Identidade (Equipe 1) e aos serviços
Frota, Despacho e Tracking (repositório `IS_delivery_logistica`).

| Tela | Rota | Quem usa | O que faz |
|---|---|---|---|
| Início | `/` | todos | Botões **Entrar** e **Criar conta**. Quem já está logado vai direto para a sua área. |
| Área do entregador | `/entregador` | ENTREGADOR | Fica disponível ou pausa, recebe a entrega, confirma coleta → saída → entrega e envia a localização (GPS ou "Simular trajeto"). |
| Acompanhar pedido | `/acompanhar` e `/acompanhar/:pedidoId` | todos os logados | Andamento do pedido, entregador, distância que falta, previsão e última posição no mapa. Atualiza sozinho. |
| Painel da frota | `/admin` | ADMIN | Lista por status, ativa e desativa, cadastra e traz entregador do Perfis. |
| Login | `/entrar`, `/oauth/callback` | — | Começo e volta do login na Identidade. |

## Login com a Identidade

O front **nunca pede o `user_id`**: ele vem do próprio token.

- **Entrar**: leva à tela de login da Identidade (`/v1/oauth/autorizar`, OAuth 2.0 Authorization
  Code com PKCE, `client_id=delivery-app`). Depois do login a Identidade devolve o navegador para
  `/oauth/callback`, e o front troca o `code` pelo token em `/v1/oauth/tokens`. Em seguida o
  usuário volta para a tela de onde saiu.
- **Criar conta**: leva ao front da Identidade (`VITE_IDENTIDADE_CADASTRO_URL`). O usuário
  fica lá depois do cadastro.
- **Vindo do sistema principal já logado**: o sistema principal manda o usuário para cá com o
  token na URL. O formato preferido é o fragmento, que não vai para servidores nem logs:
  `https://<front>/acompanhar/<pedido>#access_token=<token>`. Também são aceitos
  `?access_token=` e `?token=`. O front confere o token (`aud=delivery-api`, `exp`, `sub`,
  `role`), guarda a sessão e **apaga o token da barra de endereço**. Outra opção é mandar para
  `/entrar?voltar=/acompanhar/<pedido>`, que abre a tela de login da Identidade sem precisar
  clicar em "Entrar" e, depois do login, volta para aquela tela.
- Do token o front usa `sub` (id da conta, o mesmo do Perfis e da Frota) e `role`:
  ENTREGADOR → `/entregador`, ADMIN → `/admin`, CLIENTE e LOJA → `/acompanhar`.
- A sessão fica no `sessionStorage`, ou seja, só naquela aba. O token vale 25 min. Se a
  Identidade entregar `refresh_token`, o front renova um minuto antes de expirar; se não, encerra
  a sessão e avisa. Um **401 da Frota** também encerra a sessão.
- O front só lê as claims para montar as telas. Quem **confere** o token é a Frota, no RBAC da
  Identidade: ADMIN pode tudo; ENTREGADOR só vê o próprio cadastro; CLIENTE e LOJA recebem 403.
- O token **só vai para a Frota**. Despacho e Tracking não conferem token. Além disso, o Despacho
  repassa o token que recebe para a Frota ao montar o rastreio: com o token de um CLIENTE a Frota
  recusaria (403) e o nome do entregador sumiria do acompanhamento.

## Rodar no computador

1. Suba os serviços no repositório `IS_delivery_logistica`. O README dele explica; a Frota
   precisa do `IDENTIDADE_M2M_CLIENT_SECRET` para importar entregadores do Perfis.

   ```bash
   docker compose up -d --build
   ```

2. Neste repositório:

   ```bash
   npm ci
   ```

   ```bash
   npm run dev
   ```

3. Abra **http://localhost:5173**. A porta é fixa (`strictPort`): a Identidade só aceita voltar
   para `http://localhost:5173/oauth/callback`. Use `localhost`, não `127.0.0.1`.

No desenvolvimento o Vite repassa `/api/frota`, `/api/tracking` e `/api/despacho` para as portas
8010, 8011 e 8012. Assim não há CORS.

Para ver uma entrega andando: entre como entregador e fique disponível. Depois crie um despacho,
como o serviço de Pedidos faria (por exemplo, com a coleção do Postman do outro repositório):

```bash
curl -s -X POST localhost:8012/api/v1/despachos -H 'Content-Type: application/json' -d '{"pedidoId":"PED-1","latitudeOrigem":-8.8828,"longitudeOrigem":-36.4969,"latitudeDestino":-8.8950,"longitudeDestino":-36.4880}'
```

A entrega aparece sozinha na área do entregador. Em outra aba, logado como cliente, acompanhe o
`PED-1`.

## Variáveis

Ficam em `.env.local`, que não vai para o Git; o modelo é `.env.example`. As variáveis `VITE_*`
entram no build.

| Variável | Padrão | Para quê |
|---|---|---|
| `VITE_FROTA_URL` | `/api/frota` | URL da Frota |
| `VITE_TRACKING_URL` | `/api/tracking` | URL do Tracking |
| `VITE_DESPACHO_URL` | `/api/despacho` | URL do Despacho |
| `VITE_IDENTIDADE_AUTH_URL` | `https://identidade-auth-staging.onrender.com` | Login (OAuth) |
| `VITE_IDENTIDADE_CLIENT_ID` | `delivery-app` | Cliente OAuth cadastrado na Identidade |
| `VITE_IDENTIDADE_CADASTRO_URL` | `https://front-delivery-identidade.pages.dev` | Destino do botão "Criar conta" |
| `VITE_INTERVALO_ATUALIZACAO_MS` | `5000` | Intervalo de atualização das telas de entrega |

Nenhum segredo vai no front: tudo que está aqui é público por natureza. O segredo M2M fica só
na Frota.

## Testes e qualidade

```bash
npm run lint
```

```bash
npm run test:cov
```

```bash
npm run build
```

- 101 testes (Vitest + Testing Library) cobrem PKCE (com o vetor da RFC 7636), troca do code,
  `state` inválido, token vindo pela URL, renovação e expiração da sessão, as três telas e os
  erros dos serviços.
- A cobertura mínima é **75%** em linhas, instruções, funções e ramos (`vite.config.ts`). Hoje
  está em ~99% das linhas e ~95% dos ramos.
- O CI (`.github/workflows/ci.yml`) roda lint, testes com cobertura e build em cada push na
  `main` e em cada pull request, e guarda o relatório de cobertura.

## Deploy no Render

O `render.yaml` cria o site estático `logistica-front`. É gratuito e não dorme.

1. Faça o deploy do backend primeiro, pelo `render.yaml` do `IS_delivery_logistica`. Ele já
   libera CORS para `https://logistica-front.onrender.com`.
2. No Render: **New > Blueprint**, escolha este repositório e confirme.
3. Se o Render der outro endereço a algum serviço (quando o nome já está em uso, ele acrescenta
   um sufixo), corrija as `VITE_*` no `render.yaml` ou no painel e faça um novo deploy. Corrija
   também o `CORS_ORIGENS` dos serviços.

### O que a Identidade precisa liberar para o login funcionar no Render

Até isso ser feito, o login em produção mostra "Cliente ou endereço de retorno inválido". Já em
`http://localhost:5173` o login funciona hoje.

> Olá, Equipe 1! O front da Logística vai ficar em `https://logistica-front.onrender.com`.
> Vocês podem, no cliente OAuth `delivery-app`:
> 1. aceitar o redirect_uri `https://logistica-front.onrender.com/oauth/callback`;
> 2. liberar CORS para a origem `https://logistica-front.onrender.com` em
>    `POST /v1/oauth/tokens` (a troca do code é feita pelo navegador);
> 3. confirmar o endereço da tela de cadastro (hoje o botão "Criar conta" leva para
>    `https://front-delivery-identidade.pages.dev`);
> 4. confirmar como o sistema principal vai mandar o usuário logado para cá. Aceitamos
>    `#access_token=<token>` (preferido), `?access_token=` ou `?token=`, ou um link para
>    `/entrar?voltar=<tela>`.

## Estrutura

```
src/
  auth/        PKCE, leitura do JWT, fluxo OAuth e sessão (contexto React)
  api/         clientes HTTP da Frota, Despacho e Tracking
  components/  cabeçalho, rota protegida e etapas da entrega
  pages/       Início, Callback, Entrar, Entregador, Acompanhar, Admin
  config.ts    leitura das variáveis VITE_*
```

## Limitações conhecidas (backend)

- Despacho e Tracking não conferem token: quem souber o id de um despacho pode mudar o status
  dele ou enviar posições. Hoje só a Frota aplica o RBAC.
- O acompanhamento é pelo número do pedido. O Despacho não confere se o pedido é do cliente
  logado.
- O nome do entregador vem do Perfis. Se o perfil tiver o e-mail no lugar do nome, é isso que
  aparece.
