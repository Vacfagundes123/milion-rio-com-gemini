import { GoogleGenAI, Type } from "@google/genai";
import { Question } from '../types';

// Lista de categorias para aumentar a variedade das perguntas
const categories = {
    pt: [
      "História", "Geografia", "Ciência", "Arte", "Literatura", "Cinema",
      "Música", "Desporto", "Tecnologia", "Cultura Pop", "Mitologia", "Natureza",
      "Culinária", "Invenções", "Atualidades"
    ],
    en: [
      "History", "Geography", "Science", "Art", "Literature", "Cinema",
      "Music", "Sports", "Technology", "Pop Culture", "Mythology", "Nature",
      "Cuisine", "Inventions", "Current Events"
    ],
    de: [
        "Geschichte", "Geographie", "Wissenschaft", "Kunst", "Literatur", "Kino", "Musik", 
        "Sport", "Technologie", "Popkultur", "Mythologie", "Natur", "Küche", 
        "Erfindungen", "Aktuelles"
    ],
    es: [
        "Historia", "Geografía", "Ciencia", "Arte", "Literatura", "Cine", "Música", 
        "Deportes", "Tecnología", "Cultura Pop", "Mitología", "Naturaleza", 
        "Gastronomía", "Inventos", "Actualidad"
    ]
};

const fetchQuestionsFromGemini = async (apiKey: string, language: 'pt' | 'en' | 'de' | 'es', promptLanguage: string): Promise<Question[]> => {
  if (!apiKey) {
    throw new Error("API Key is missing. Please provide a valid API key.");
  }

  const ai = new GoogleGenAI({ apiKey });

  // Seleciona aleatoriamente 4 categorias para cada novo jogo, com base no idioma
  const languageCategories = categories[language];
  const shuffledCategories = languageCategories.sort(() => 0.5 - Math.random());
  const selectedCategories = shuffledCategories.slice(0, 4).join(', ');
  
  // Adiciona um ID único para garantir uma nova geração de perguntas a cada jogo
  const uniqueGameId = Date.now();

  const prompt = `Gera 15 perguntas de escolha múltipla ao estilo 'Quem Quer Ser Milionário' para um novo jogo com o ID único ${uniqueGameId}.
  As perguntas devem abranger uma mistura de tópicos, incluindo especificamente ${selectedCategories}, e devem aumentar progressivamente de dificuldade.
  A primeira pergunta deve ser extremamente fácil e sobre conhecimento geral, mas **evita usar perguntas comuns ou clichês sobre capitais de países (como 'Qual é a capital de Portugal?').** Sê criativo com a pergunta fácil.
  A décima quinta pergunta deve ser muito difícil, adequada para um especialista.
  Cada pergunta deve ter exatamente 4 opções, com apenas uma resposta correta.
  As perguntas e respostas devem ser em ${promptLanguage}.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              description: "Um array de 15 perguntas de trivialidades.",
              items: {
                type: Type.OBJECT,
                properties: {
                  question: {
                    type: Type.STRING,
                    description: "O texto da pergunta."
                  },
                  options: {
                    type: Type.ARRAY,
                    description: "Um array de exatamente 4 respostas possíveis.",
                    items: {
                      type: Type.STRING
                    }
                  },
                  answer: {
                    type: Type.STRING,
                    description: "A resposta correta, que deve ser uma das opções fornecidas."
                  }
                },
                required: ["question", "options", "answer"]
              }
            }
          },
          required: ["questions"]
        }
      }
    });

    const jsonText = response.text;
    const parsed = JSON.parse(jsonText);
    
    // Validação básica
    if (!parsed.questions || !Array.isArray(parsed.questions) || parsed.questions.length !== 15) {
      throw new Error("Formato de perguntas inválido recebido da API.");
    }

    return parsed.questions as Question[];
  } catch (error) {
    console.error("Erro ao obter perguntas do Gemini:", error);
    if (error instanceof Error) {
        throw new Error(`Failed to generate questions: ${error.message}`);
    }
    throw new Error("Ocorreu um erro desconhecido ao obter perguntas da API Gemini.");
  }
};

export { fetchQuestionsFromGemini };