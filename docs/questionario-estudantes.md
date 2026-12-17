# Perguntas e respostas de estudantes

Texto para enviar a estudantes de bioinformática. As respostas aparecem na página **Formações** do Bioinf.pt, dentro de cada curso.

---

Olá! Estou a construir o Bioinf.pt, um site que liga a comunidade de bioinformática em Portugal. Quero que quem está a pensar em candidatar-se a um curso possa ler a experiência de quem o frequenta.

Podes responder em poucas linhas, a todas ou só às que quiseres. Demora uns 10 minutos.

**Curso e universidade:**
**Ano em que estás ou terminaste:**
**Como queres ser identificado/a** (primeiro nome e ano, só o curso, ou anónimo):
**Posso publicar as tuas respostas no site?** Sim / Não

**1. Porque escolheste este curso e o que esperavas encontrar?**

(resposta)

**2. Qual era a tua formação de base e sentiste dificuldades, em biologia ou em programação?**

(resposta)

**3. Como é um semestre típico? Que carga de trabalho e que tipo de aulas e projetos?**

(resposta)

**4. Que linguagens e ferramentas usas no dia a dia do curso?**

(resposta)

**5. Qual foi a unidade curricular de que mais gostaste e porquê?**

(resposta)

**6. Há estágio ou dissertação? Onde a fizeste ou onde pensas fazê-la?**

(resposta)

**7. Que caminhos seguem os colegas: doutoramento, investigação, indústria?**

(resposta)

**8. Que conselho darias a quem está a pensar candidatar-se?**

(resposta)

---

Obrigado! Devolve-me isto por email (ola@bioinf.pt) ou diretamente por mensagem.

## Como publicar as respostas (para quem gere o site)

Em `data/cursos.json`, no curso correspondente, preenche a lista `qa`. Cada estudante é um objeto; as chaves de `respostas` são os `id` das perguntas:

```json
"qa": [
  {
    "aluno": "Marta, 2.º ano",
    "respostas": {
      "porque": "...",
      "base": "...",
      "dia": "..."
    }
  }
]
```

Perguntas sem resposta continuam a mostrar a moldura vazia. As perguntas editam-se em `perguntas`, no início do mesmo ficheiro.
