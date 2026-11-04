const express = require("express");
const app = express();
app.use(express.json());

let musicas = [];
let id = 1;

//get
app.get("/musicas", (req, res) => {
  res.json(musicas);
});

app.get("/musicas/caros", (req, res) => {
  const musicasCaros = musicas.filter(p => p.preco > 1000);
  if (!musicasCaros) {
    return res.status(404).json({
      erro: "musica(s) não encontrado(s)"
    });
  }
  res.send(musicasCaros);
});

app.get("/musicas/baratos", (req, res) => {
  const musicasBaratos = musicas.filter(p => p.preco < 200);
  if (!musicasBaratos) {
    return res.status(404).json({
      erro: "musica(s) não encontrado(s)"
    });
  }
  res.send(musicasBaratos);
});


app.get("/musicas/:id", (req, res) => {
  const musica = musicas.find(p => p.id ==
    req.params.id);
  if (!musica) {
    return res.status(404).json({
      erro: "musica não encontrado"
    });
  }
  res.json(musica);
});

//post
app.post("/musicas", (req, res) => {
  const body = req.body;

  if (Array.isArray(body)) {
    const musicasCadastrados = [];
    const erros = [];

    body.forEach((musica, index) => {
      const { nome, preco } = musica;

      if (!nome || !preco) {
        erros.push({
          index,
          musica,
          erro: "Dados inválidos"
        });
        return;
      }

      const novomusica = {
        id: id++,
        nome,
        preco
      };

      musicas.push(novomusica);
      musicasCadastrados.push(novomusica);
    });

    if (erros.length > 0) {
      return res.status(207).json({
        cadastrados: musicasCadastrados,
        erros: erros
      });
    }

    return res.status(201).json({
      mensagem: `${musicasCadastrados.length} musicas cadastrados`,
      musicas: musicasCadastrados
    });
  }

  //Se for só um
  const { nome, preco } = req.body;
  if (!nome || !preco) {
    return res.status(400).json({
      erro: "Dados inválidos"
    });
  }
  const novomusica = {
    id: id++,
    nome,
    preco
  };
  musicas.push(novomusica);
  res.status(201).json(novomusica);
});

//porta pra subir o servidor
app.listen(3000, () => {
  console.log("Servidor rodando na porta 3000");
});