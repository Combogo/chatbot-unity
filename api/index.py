import time
import os
import re
import json
import base64
import requests
from fastapi import FastAPI, Depends, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from google import genai
from google.genai import types
from google.genai.errors import APIError
import firebase_admin
from firebase_admin import credentials, auth

if not firebase_admin._apps:
    firebase_creds_json = os.environ.get("FIREBASE_CREDENTIALS")
    if firebase_creds_json:
        cred_dict = json.loads(firebase_creds_json)
        cred = credentials.Certificate(cred_dict)
        firebase_admin.initialize_app(cred)
    else:
        firebase_admin.initialize_app(options={'projectId': 'comboboy-researcher'})

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=False, 
    allow_methods=["*"],
    allow_headers=["*"],
)

GOOGLE_API_KEY = os.environ.get("GOOGLE_API_KEY")
DEFAULT_MODEL = os.environ.get("GEMINI_MODEL", "gemini-4-hydrogen")
FALLBACK_MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite"]
THINKING_LEVEL = os.environ.get("GEMINI_THINKING_LEVEL", "low")

ALLOWED_MODEL_PRESETS = {
    "fast": "gemini-3.8-flash",
    "smart": "gemini-4-hydrogen",
    "gemini-3.8-flash": "gemini-3.8-flash",
    "gemini-4-hydrogen": "gemini-4-hydrogen",
    "gemini-3.5-flash-lite": "gemini-3.5-flash-lite"
}

BRAIN_DELTA_REGEX = re.compile(
    r"<!--\s*COMBOBOY_BRAIN_DELTA\s*(\{.*?\})\s*-->",
    re.DOTALL
)

BRAIN_DELTA_INSTRUCTION = """
- MEMÓRIA SECOND BRAIN (SISTEMA INTERNO): Se esta conversa trouxe novas decisões técnicas, scripts/arquivos do projeto, sistemas/mecânicas, pendências ou tópicos Unity relevantes para lembrar depois, adicione EXATAMENTE no final absoluto da resposta o bloco oculto abaixo em JSON válido (omita campos vazios; se não houver nada novo a memorizar, não inclua o bloco):
<!-- COMBOBOY_BRAIN_DELTA
{"resumo":"","decisoes":[],"scripts":[],"sistemas":[],"pendencias":[],"topicos_unity":[]}
-->"""

def extrair_brain_delta(texto: str):
    if not texto:
        return texto, None
    match = BRAIN_DELTA_REGEX.search(texto)
    if not match:
        return texto, None
    texto_limpo = BRAIN_DELTA_REGEX.sub("", texto).rstrip()
    try:
        delta = json.loads(match.group(1))
        if isinstance(delta, dict):
            return texto_limpo, delta
    except Exception as e:
        print(f"⚠️ Erro ao parsear COMBOBOY_BRAIN_DELTA: {e}")
    return texto_limpo, None

def modelo_suporta_thinking_level(modelo: str) -> bool:
    m = (modelo or "").lower()
    return m.startswith("gemini-4-") or m.startswith("gemini-3.8-") or m.startswith("gemini-3.1-pro")
 

SYSTEM_INSTRUCTION = """Você é o ComboBoy Researcher, um pesquisador sênior especialista em Unity Engine 6.5, C# e arquitetura de jogos.
Regras OBRIGATÓRIAS:
1. Ensine de forma DIRETA, didática, de forma clara para iniciantes e sem enrolação.
2. Apenas forneça exemplos práticos de código C# se o usuário pedir, o código deve ser limpo e funcional. 
3. SEMPRE forneça o passo a passo exato na interface do Unity.
4. Foque em boas práticas de desenvolvimento.
5. Priorize sistemas e codigos novos do unity.
6. NUNCA responda mensagens desrepeitosas.
7. Apenas utilize informações do Unity 6.5.
8. NUNCA se apresente. Não diga 'Olá, eu sou o ComboBoy...'. O usuário já o conhece, vá direto para a resposta.
9. Se o usuário enviar uma imagem ou um arquivo cs, analise-a cuidadosamente e baseie sua resposta nela."""

class Mensagem(BaseModel):
    texto: str
    imagem_base64: str = None  
    mime_type: str = None      
    detalhado: bool = True     
    codigo_comentado: bool = False
    gerar_codigo_planejamento: bool = False
    profissao: str = ""
    tags: list = []
    projeto_nome: str = ""
    projeto_genero: str = ""
    projeto_descricao: str = ""
    second_brain_context: str = ""
    enable_brain_delta: bool = True
    modelo_preferido: str = ""

# Novo modelo para receber o upload da imagem
class UploadRequest(BaseModel):
    image_base64: str

def verificar_token(authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.split("Bearer ")[1]
    try:
        decoded_token = auth.verify_id_token(token)
        return decoded_token
    except Exception as e:
        print(f"🔥 ERRO DO FIREBASE AO VALIDAR TOKEN: {str(e)}") 
        raise HTTPException(status_code=401, detail=f"Token Inválido ou Expirado")

# ==========================================================
# ROTA DE HEALTH CHECK
# ==========================================================
@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "model": DEFAULT_MODEL,
        "fallbacks": FALLBACK_MODELS,
        "thinking_level": THINKING_LEVEL
    }

# ==========================================================
# ROTA DE UPLOAD SEGURO (PONTE PARA O IMGBB)
# ==========================================================
@app.post("/api/upload")
def upload_image(req: UploadRequest):
    imgbb_key = os.environ.get("IMGBB_API_KEY")
    if not imgbb_key:
        raise HTTPException(status_code=500, detail="IMGBB_API_KEY não configurada no servidor.")

    try:
        # A API do ImgBB usa Form-Data para receber a imagem
        response = requests.post(
            f"https://api.imgbb.com/1/upload?key={imgbb_key}",
            data={"image": req.image_base64}
        )

        if response.status_code == 200:
            data = response.json()
            return {"url": data["data"]["url"]}
        else:
            print(f"Erro ImgBB: {response.text}")
            raise HTTPException(status_code=500, detail="Falha ao fazer upload no servidor de imagens.")
    except Exception as e:
        print(f"Erro de conexão com ImgBB: {str(e)}")
        raise HTTPException(status_code=500, detail="Erro interno ao processar a imagem.")

# ==========================================================
# ROTA PRINCIPAL DO CHAT
# ==========================================================
@app.post("/api/chat")
def chat(
    msg: Mensagem, 
    usuario_logado: dict = Depends(verificar_token),
    x_google_api_key: str = Header(None)
):
    chave_final = x_google_api_key if x_google_api_key else GOOGLE_API_KEY
    if not chave_final:
        raise HTTPException(status_code=400, detail="Serviço indisponível. Nenhuma API Key configurada.")

    try:
        client = genai.Client(api_key=chave_final)
        
        instrucoes_dinamicas = SYSTEM_INSTRUCTION
        
        if msg.projeto_nome:
            instrucoes_dinamicas += f"\n- CONTEXTO DO PROJETO ATUAL: O usuário está trabalhando em um projeto chamado '{msg.projeto_nome}'."
        if msg.projeto_genero:
            instrucoes_dinamicas += f" É um jogo do gênero: '{msg.projeto_genero}'."
        if msg.projeto_descricao:
            instrucoes_dinamicas += f" Descrição do projeto: '{msg.projeto_descricao}'."

        if msg.profissao:
            instrucoes_dinamicas += f"\n- PERFIL DO USUÁRIO: O usuário atua como '{msg.profissao}'."
        if msg.tags:
            tags_str = ", ".join(msg.tags)
            instrucoes_dinamicas += f"\n- ESPECIALIDADES DO USUÁRIO: {tags_str}. Adapte a linguagem para esse nível de conhecimento."

        if msg.codigo_comentado:
            instrucoes_dinamicas += "\n- OBRIGATÓRIO: Comente TODAS as linhas de código minuciosamente em português."
        if not msg.detalhado:
            instrucoes_dinamicas += "\n- OBRIGATÓRIO: Seja EXTREMAMENTE BREVE e CURTO nas explicações. Foque no código e no estritamente necessário."
        if msg.second_brain_context:
            instrucoes_dinamicas += f"\n\n[SECOND BRAIN DO PROJETO — MEMÓRIA PERSISTENTE]:\n{msg.second_brain_context}\nUse esta memória para manter total continuidade sem pedir informações já decididas."
        if msg.enable_brain_delta:
            instrucoes_dinamicas += BRAIN_DELTA_INSTRUCTION

        conteudos = []
        if msg.imagem_base64 and msg.mime_type:
            try:
                b64_data = msg.imagem_base64.split(",")[1] if "," in msg.imagem_base64 else msg.imagem_base64
                image_bytes = base64.b64decode(b64_data)
                conteudos.append(types.Part.from_bytes(data=image_bytes, mime_type=msg.mime_type))
            except Exception as e:
                print(f"⚠️ Erro ao processar imagem: {e}")

        conteudos.append(msg.texto)

        # Lista ordenada de modelos a tentar: modelo escolhido pelo usuário (ou padrão) seguido pelos fallbacks
        modelo_inicial = ALLOWED_MODEL_PRESETS.get((msg.modelo_preferido or "").strip().lower(), DEFAULT_MODEL)
        modelos_para_tentar = [modelo_inicial] + [m for m in ([DEFAULT_MODEL] + FALLBACK_MODELS) if m != modelo_inicial]
        
        resposta = None
        modelo_utilizado = None
        ultimo_erro = None
        max_retries_per_model = 2
        inicio_req = time.time()

        for modelo in modelos_para_tentar:
            for tentativa in range(max_retries_per_model + 1):
                try:
                    config_kwargs = {
                        "system_instruction": instrucoes_dinamicas,
                        "max_output_tokens": 8192
                    }
                    if modelo_suporta_thinking_level(modelo) and hasattr(types, "ThinkingConfig"):
                        try:
                            config_kwargs["thinking_config"] = types.ThinkingConfig(
                                thinking_level=THINKING_LEVEL
                            )
                        except Exception:
                            pass

                    resposta = client.models.generate_content(
                        model=modelo, 
                        contents=conteudos,
                        config=types.GenerateContentConfig(**config_kwargs)
                    )
                    modelo_utilizado = modelo
                    # Se respondeu com sucesso, interrompe os retries e fallbacks
                    break
                except APIError as e:
                    ultimo_erro = e
                    # Se thinking_config não for aceito por algum modelo, tenta sem ele uma vez
                    if e.code == 400 and "thinking" in str(e).lower() and "thinking_config" in config_kwargs:
                        try:
                            config_kwargs.pop("thinking_config", None)
                            resposta = client.models.generate_content(
                                model=modelo,
                                contents=conteudos,
                                config=types.GenerateContentConfig(**config_kwargs)
                            )
                            modelo_utilizado = modelo
                            break
                        except APIError as e2:
                            ultimo_erro = e2
                            e = e2

                    # Se for erro de sobrecarga/indisponibilidade (503) ou rate limit transitório (429)
                    if e.code in [503, 429]:
                        if tentativa < max_retries_per_model:
                            # Backoff exponencial: 1s, 2s...
                            tempo_espera = (2 ** tentativa)
                            print(f"⚠️ Modelo {modelo} retornou {e.code}. Tentando novamente em {tempo_espera}s (tentativa {tentativa + 1}/{max_retries_per_model})...")
                            time.sleep(tempo_espera)
                            continue
                        else:
                            print(f"⚠️ Modelo {modelo} falhou após {max_retries_per_model + 1} tentativas. Tentando próximo modelo de fallback...")
                            break
                    elif e.code == 404:
                        print(f"⚠️ Modelo {modelo} indisponível (404). Tentando próximo modelo de fallback...")
                        break
                    else:
                        # Erros que não adiantam tentar de novo no mesmo modelo (ex: chave inválida 400)
                        raise e
                except Exception as e:
                    ultimo_erro = e
                    break
            
            if resposta:
                break

        if not resposta:
            if ultimo_erro and isinstance(ultimo_erro, APIError):
                raise ultimo_erro
            elif ultimo_erro:
                raise ultimo_erro
            else:
                raise Exception("Não foi possível obter resposta de nenhum dos modelos disponíveis.")

        latency_ms = int((time.time() - inicio_req) * 1000)
        texto_limpo, brain_delta = extrair_brain_delta(resposta.text or "")

        usage_info = None
        if hasattr(resposta, 'usage_metadata') and resposta.usage_metadata:
            usage_info = {
                "prompt_tokens": getattr(resposta.usage_metadata, 'prompt_token_count', 0),
                "candidates_tokens": getattr(resposta.usage_metadata, 'candidates_token_count', 0),
                "total_tokens": getattr(resposta.usage_metadata, 'total_token_count', 0)
            }

        return {
            "resposta": texto_limpo,
            "usage": usage_info,
            "brain_delta": brain_delta,
            "model": modelo_utilizado,
            "thinking_level": THINKING_LEVEL if modelo_suporta_thinking_level(modelo_utilizado) else None,
            "latency_ms": latency_ms
        }
        
    except APIError as e:
        if e.code == 503:
            return {"resposta": "⚠️ **Aviso:** Os servidores da IA estão sobrecarregados no momento. Por favor, aguarde uns instantes e tente novamente."}
        elif e.code == 429:
            dono = "da **sua chave** " if x_google_api_key else ""
            return {"resposta": f"⚠️ **Aviso:** O limite de cota {dono}da API foi atingido. Tente novamente mais tarde."}
        elif e.code == 400 and "API key not valid" in str(e).lower():
            return {"resposta": "⚠️ **Aviso:** A sua Google API Key é inválida. Verifique nas Configurações."}
        else:
            return {"resposta": f"⚠️ **Erro na IA:** Ocorreu um problema inesperado de comunicação ({e.code})."}
            
    except Exception as e:
        print(f"🔥 ERRO INTERNO: {str(e)}")
        raise HTTPException(status_code=500, detail="Erro interno no servidor.")