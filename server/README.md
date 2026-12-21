# msi-api

API do site da MSI. Recebe os chamados técnicos e os pedidos de orçamento de usinagem do formulário e envia por e-mail usando o Resend.

## Render (Web Service)

| Campo          | Valor            |
|----------------|------------------|
| Root Directory | `server`         |
| Runtime        | Node             |
| Build Command  | `npm install`    |
| Start Command  | `npm start`      |
| Health Check   | `/api/health`    |

## Variáveis de ambiente

| Nome              | Exemplo                                        |
|-------------------|------------------------------------------------|
| `RESEND_API_KEY`  | `re_xxxxxxxx`                                  |
| `MAIL_TO`         | `contato@msiautomacao.net`                     |
| `MAIL_FROM`       | `Site MSI <site@msiautomacao.net>`             |
| `ALLOWED_ORIGINS` | `https://msiautoma-o.onrender.com`             |

Sem `RESEND_API_KEY` a API roda em **modo teste**: aceita o chamado e só mostra os dados no log do Render.

Sem domínio verificado no Resend, use `MAIL_FROM=Site MSI <onboarding@resend.dev>`. Nesse caso, `MAIL_TO` precisa ser o e-mail da conta do Resend.

## Rodar no computador

```
cd server
npm install
ALLOWED_ORIGINS=http://localhost:8080 npm start
```
