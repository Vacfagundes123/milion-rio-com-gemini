import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { GameStatus, Lifeline, LifelineState, Question, GameOverReason } from './types';
import { PRIZE_AMOUNTS } from './constants';
import { fetchQuestionsFromGemini } from './services/geminiService';
import Spinner from './components/Spinner';
import AudienceChart from './components/AudienceChart';
import { t, Language } from './localization';

const App: React.FC = () => {
    const [apiKey, setApiKey] = useState<string | null>(() => localStorage.getItem('gemini-api-key'));
    const [apiKeyInput, setApiKeyInput] = useState('');
    const [gameStatus, setGameStatus] = useState<GameStatus>(GameStatus.READY);
    const [questions, setQuestions] = useState<Question[]>([]);
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
    const [visibleOptions, setVisibleOptions] = useState<string[]>([]);
    const [lifelines, setLifelines] = useState<LifelineState>({
        fiftyFifty: false,
        phoneAFriend: false,
        askTheAudience: false,
    });
    const [modalContent, setModalContent] = useState<{ title: string; body: React.ReactNode } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [language, setLanguage] = useState<Language>('pt');
    const [timeLeft, setTimeLeft] = useState(300);
    const [gameOverReason, setGameOverReason] = useState<GameOverReason>('wrongAnswer');

    const currentQuestion = useMemo(() => questions[currentQuestionIndex], [questions, currentQuestionIndex]);

    const startNewGame = useCallback(() => {
        if (!apiKey) {
            setError("A Chave de API não está definida.");
            return;
        }
        setError(null);
        setGameStatus(GameStatus.LOADING);
        setGameOverReason('wrongAnswer');
        const promptLanguage = t('promptLanguage', language);
        fetchQuestionsFromGemini(apiKey, language, promptLanguage)
            .then(fetchedQuestions => {
                setQuestions(fetchedQuestions);
                setCurrentQuestionIndex(0);
                setLifelines({ fiftyFifty: false, phoneAFriend: false, askTheAudience: false });
                setSelectedAnswer(null);
                setGameStatus(GameStatus.PLAYING);
            })
            .catch(err => {
                console.error(err);
                if (err instanceof Error && (err.message.includes('API key not valid') || err.message.includes('400'))) {
                    setError(t('invalidApiKeyError', language));
                    localStorage.removeItem('gemini-api-key');
                    setApiKey(null);
                } else {
                    setError(t('errorMessage', language));
                }
                setGameStatus(GameStatus.READY);
            });
    }, [apiKey, language]);

    useEffect(() => {
        if (gameStatus === GameStatus.PLAYING && currentQuestion) {
            setVisibleOptions(currentQuestion.options);
        }
    }, [gameStatus, currentQuestion]);
    
    useEffect(() => {
        if (gameStatus === GameStatus.PLAYING) {
            setTimeLeft(300);
        }
    }, [currentQuestionIndex, gameStatus]);

    useEffect(() => {
        const isTimerActive = gameStatus === GameStatus.PLAYING || gameStatus === GameStatus.ANSWER_SELECTED;

        if (!isTimerActive) {
            return;
        }

        if (timeLeft <= 0) {
            setGameOverReason('timeUp');
            setGameStatus(GameStatus.GAME_OVER);
            return;
        }

        const timerId = setInterval(() => {
            setTimeLeft(prevTime => prevTime - 1);
        }, 1000);

        return () => clearInterval(timerId);
    }, [timeLeft, gameStatus]);
    
    const handleLanguageChange = (newLang: Language) => {
        if (language === newLang) return;
        if (gameStatus !== GameStatus.READY) {
            setGameStatus(GameStatus.READY);
            setQuestions([]);
            setCurrentQuestionIndex(0);
            setSelectedAnswer(null);
            setVisibleOptions([]);
            setLifelines({ fiftyFifty: false, phoneAFriend: false, askTheAudience: false });
            setModalContent(null);
            setError(null);
            setGameOverReason('wrongAnswer');
        }
        setLanguage(newLang);
    };

    const handleAnswerSelect = (option: string) => {
        if (gameStatus === GameStatus.PLAYING || gameStatus === GameStatus.ANSWER_SELECTED) {
            setSelectedAnswer(option);
            setGameStatus(GameStatus.ANSWER_SELECTED);
        }
    };

    const handleConfirmAnswer = () => {
        if (!selectedAnswer) return;
        setGameStatus(GameStatus.ANSWER_CONFIRMED);

        setTimeout(() => {
            if (selectedAnswer === currentQuestion.answer) {
                if (currentQuestionIndex === questions.length - 1) {
                    setGameStatus(GameStatus.WINNER);
                } else {
                    setCurrentQuestionIndex(prev => prev + 1);
                    setSelectedAnswer(null);
                    setGameStatus(GameStatus.PLAYING);
                }
            } else {
                setGameOverReason('wrongAnswer');
                setGameStatus(GameStatus.GAME_OVER);
            }
        }, 3000);
    };

    const useLifeline = (lifeline: Lifeline) => {
        if (lifelines[lifeline] || gameStatus !== GameStatus.PLAYING) return;
        setLifelines(prev => ({ ...prev, [lifeline]: true }));

        switch (lifeline) {
            case 'fiftyFifty':
                const incorrectOptions = currentQuestion.options.filter(opt => opt !== currentQuestion.answer);
                const shuffled = incorrectOptions.sort(() => 0.5 - Math.random());
                const optionsToRemove = shuffled.slice(0, 2);
                setVisibleOptions(currentQuestion.options.filter(opt => !optionsToRemove.includes(opt)));
                break;
            case 'phoneAFriend':
                const friendOptions = [currentQuestion.answer, ...currentQuestion.options.filter(o => o !== currentQuestion.answer).sort(() => 0.5 - Math.random())];
                const friendChoice = Math.random() < 0.75 ? friendOptions[0] : friendOptions[1];
                setModalContent({
                    title: t('phoneAFriend', language),
                    body: (
                        <div className="text-center">
                            <p className="text-lg mb-4">{t('friendThinksIs', language)}</p>
                            <p className="text-2xl font-bold text-yellow-400">{friendChoice}</p>
                        </div>
                    )
                });
                break;
            case 'askTheAudience':
                const audienceData = visibleOptions.map(option => {
                    const isCorrect = option === currentQuestion.answer;
                    const basePercentage = isCorrect ? 50 + Math.random() * 20 : Math.random() * 30;
                    return { option: option.substring(0,1), percentage: 0, target: basePercentage };
                });
                const total = audienceData.reduce((sum, d) => sum + d.target, 0);
                audienceData.forEach(d => d.target = Math.round((d.target / total) * 100));
                
                const finalTotal = audienceData.reduce((sum, d) => sum + d.target, 0);
                if (finalTotal !== 100 && audienceData.length > 0) {
                  audienceData[0].target += (100 - finalTotal);
                }

                setModalContent({
                    title: t('askTheAudience', language),
                    body: <AudienceChart data={audienceData.map(d => ({ option: d.option, percentage: d.target }))} />
                });
                break;
        }
    };
    
    const getAnswerClass = (option: string) => {
        if (gameStatus === GameStatus.ANSWER_CONFIRMED) {
            if (option === currentQuestion.answer) return 'bg-green-600 animate-pulse';
            if (option === selectedAnswer) return 'bg-red-600';
        }
        if (option === selectedAnswer) {
            return 'bg-yellow-500';
        }
        return 'bg-blue-800 hover:bg-blue-700';
    };
    
    const LifelineIcon = ({ name, used, onClick }: { name: Lifeline, used: boolean, onClick: () => void }) => {
        const icons: Record<Lifeline, string> = {
            fiftyFifty: '50:50',
            phoneAFriend: '📞',
            askTheAudience: '📊'
        };
        return (
            <button
                onClick={onClick}
                disabled={used}
                className={`w-16 h-16 md:w-20 md:h-20 rounded-full border-4 ${used ? 'border-red-500 opacity-50' : 'border-yellow-400 hover:bg-yellow-400'} flex items-center justify-center text-white text-2xl font-bold transition-all duration-300`}
            >
                {icons[name]}
            </button>
        );
    };

    const handleApiKeySubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedKey = apiKeyInput.trim();
        if (trimmedKey) {
            localStorage.setItem('gemini-api-key', trimmedKey);
            setApiKey(trimmedKey);
            setApiKeyInput('');
            setError(null);
        }
    };

    const renderApiKeyInput = () => (
        <div className="flex flex-col items-center justify-center h-full text-center p-4">
            <h1 className="text-4xl font-bold text-yellow-400 mb-4">{t('enterApiKeyTitle', language)}</h1>
            <p className="text-white mb-6 max-w-md">{t('enterApiKeyDescription', language)}</p>
            <form onSubmit={handleApiKeySubmit} className="w-full max-w-md">
                <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder={t('apiKeyInputPlaceholder', language)}
                    className="w-full p-3 mb-4 bg-blue-800 border-2 border-yellow-400 rounded text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-yellow-500"
                    aria-label={t('apiKeyInputPlaceholder', language)}
                />
                <button
                    type="submit"
                    className="bg-yellow-500 text-blue-900 font-bold py-3 px-8 rounded-full text-xl hover:bg-yellow-400 transform hover:scale-105 transition-transform duration-300 disabled:opacity-50 disabled:scale-100 disabled:cursor-not-allowed"
                    disabled={!apiKeyInput.trim()}
                >
                    {t('saveApiKeyButton', language)}
                </button>
            </form>
            {error && <p className="text-red-500 bg-red-100 p-3 rounded-md mt-4 max-w-md text-red-800">{error}</p>}
            <p className="mt-6 text-sm">
                <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className="text-yellow-300 hover:underline">
                    {t('getApiKeyLinkText', language)}
                </a>
            </p>
        </div>
    );

    const renderGameContent = () => {
        if(modalContent) {
            return (
                 <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50">
                    <div className="bg-blue-900 border-4 border-yellow-400 rounded-lg p-8 text-white max-w-sm w-full">
                        <h2 className="text-2xl font-bold mb-4 text-center">{modalContent.title}</h2>
                        <div>{modalContent.body}</div>
                        <button onClick={() => setModalContent(null)} className="mt-6 w-full bg-yellow-500 text-blue-900 font-bold py-2 px-4 rounded hover:bg-yellow-400">
                            {t('close', language)}
                        </button>
                    </div>
                </div>
            )
        }
        
        if (gameStatus === GameStatus.LOADING) {
            return <div className="flex flex-col items-center justify-center h-full"><Spinner /><p className="mt-4 text-yellow-400">{t('loadingQuestions', language)}</p></div>;
        }

        if (gameStatus === GameStatus.READY || error) {
            return (
                <div className="flex flex-col items-center justify-center h-full text-center">
                    <h1 className="text-5xl font-bold text-yellow-400 mb-2">{t('appTitle', language)}</h1>
                    <p className="text-xl text-white mb-8">{t('appDescription', language)}</p>
                    {error && <p className="text-red-500 bg-red-100 p-3 rounded-md mb-4 max-w-md text-red-800">{error}</p>}
                    <button onClick={startNewGame} className="bg-yellow-500 text-blue-900 font-bold py-3 px-8 rounded-full text-2xl hover:bg-yellow-400 transform hover:scale-105 transition-transform duration-300">
                        {t('startGame', language)}
                    </button>
                </div>
            );
        }

        if (gameStatus === GameStatus.GAME_OVER || gameStatus === GameStatus.WINNER) {
            const prize = gameStatus === GameStatus.WINNER ? PRIZE_AMOUNTS[PRIZE_AMOUNTS.length - 1] : (currentQuestionIndex > 0 ? PRIZE_AMOUNTS[currentQuestionIndex - 1] : "0 ❤️");
             return (
                <div className="flex flex-col items-center justify-center h-full text-center">
                    <h1 className="text-5xl font-bold text-yellow-400 mb-4">{gameStatus === GameStatus.WINNER ? t('congratulations', language) : t('gameOver', language)}</h1>
                    {gameStatus === GameStatus.GAME_OVER && gameOverReason === 'timeUp' && (
                        <p className="text-2xl text-red-500 mb-4">{t('timeIsUp', language)}</p>
                    )}
                    <p className="text-2xl text-white mb-8">{t('youWon', language, { prize })}</p>
                    {gameStatus !== GameStatus.WINNER && <p className="text-white text-lg mb-4">{t('correctAnswerWas', language)} <span className="font-bold text-green-400">{currentQuestion.answer}</span></p>}
                    <button onClick={startNewGame} className="bg-yellow-500 text-blue-900 font-bold py-3 px-8 rounded-full text-2xl hover:bg-yellow-400 transform hover:scale-105 transition-transform duration-300">
                        {t('playAgain', language)}
                    </button>
                </div>
            );
        }

        if (!currentQuestion) return <div className="flex items-center justify-center h-full"><Spinner/></div>;

        return (
            <div className="flex flex-col h-full">
                <div className="flex justify-around items-center p-4">
                    <LifelineIcon name="fiftyFifty" used={lifelines.fiftyFifty} onClick={() => useLifeline('fiftyFifty')} />
                    <LifelineIcon name="phoneAFriend" used={lifelines.phoneAFriend} onClick={() => useLifeline('phoneAFriend')} />
                    <LifelineIcon name="askTheAudience" used={lifelines.askTheAudience} onClick={() => useLifeline('askTheAudience')} />
                </div>
                <div className="flex-grow flex items-center justify-center p-4">
                    <div className="bg-blue-900 text-white w-full max-w-4xl text-center p-6 md:p-8 rounded-lg border-4 border-blue-700 shadow-2xl">
                        <p className="text-2xl md:text-3xl">{currentQuestion.question}</p>
                    </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4">
                    {visibleOptions.map((option, i) => (
                        <button 
                            key={i}
                            onClick={() => handleAnswerSelect(option)}
                            disabled={gameStatus === GameStatus.ANSWER_CONFIRMED}
                            className={`w-full p-4 rounded-lg border-2 border-yellow-400 text-white text-lg font-semibold transition-colors duration-300 ${getAnswerClass(option)}`}
                        >
                           <span className="text-yellow-400 font-bold mr-2">{String.fromCharCode(65 + currentQuestion.options.indexOf(option))}:</span> {option}
                        </button>
                    ))}
                </div>
                 {gameStatus === GameStatus.ANSWER_SELECTED && (
                    <div className="p-4 flex justify-center">
                        <button onClick={handleConfirmAnswer} className="bg-green-500 text-white font-bold py-3 px-12 rounded-full text-xl hover:bg-green-400 transition-transform duration-300 animate-pulse">
                            {t('confirmAnswer', language)}
                        </button>
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="bg-gradient-to-b from-blue-900 to-black min-h-screen text-white font-sans flex flex-col md:flex-row">
            <main className="w-full md:w-3/4 p-2 md:p-4 relative">
                 {(gameStatus === GameStatus.PLAYING || gameStatus === GameStatus.ANSWER_SELECTED) && (
                    <div className="absolute top-4 left-4 z-20">
                        <div className={`
                            w-16 h-16 md:w-20 md:h-20 rounded-full flex items-center justify-center
                            bg-blue-900 bg-opacity-75 border-4 transition-colors duration-500
                            ${timeLeft <= 10 ? 'border-red-500 text-red-500' : 'border-yellow-400 text-yellow-400'}
                        `}>
                            <span className="text-3xl font-bold">{timeLeft}</span>
                        </div>
                    </div>
                )}
                 <div className="absolute top-2 right-2 md:top-4 md:right-4 z-10">
                    <select
                        value={language}
                        onChange={(e) => handleLanguageChange(e.target.value as Language)}
                        className="bg-blue-800 text-white font-bold border-2 border-yellow-400 rounded-md p-2 cursor-pointer focus:outline-none focus:ring-2 focus:ring-yellow-500"
                        aria-label={t('selectLanguage', language)}
                    >
                        <option value="pt">PT</option>
                        <option value="en">EN</option>
                        <option value="de">DE</option>
                        <option value="es">ES</option>
                    </select>
                </div>
                {apiKey ? renderGameContent() : renderApiKeyInput()}
            </main>
            <aside className="w-full md:w-1/4 bg-blue-900 p-4 border-t-4 md:border-t-0 md:border-l-4 border-blue-700">
                <h2 className="text-2xl font-bold text-center text-yellow-400 mb-4">{t('prizeLadder', language)}</h2>
                <ul className="flex flex-row flex-wrap md:flex-col justify-center">
                    {[...PRIZE_AMOUNTS].reverse().map((amount, i) => {
                        const level = PRIZE_AMOUNTS.length - 1 - i;
                        const isCurrent = level === currentQuestionIndex;
                        const isAchieved = level < currentQuestionIndex;
                        return (
                            <li key={amount} className={`text-lg p-2 rounded transition-colors duration-300 m-1 md:m-0 md:mb-1 text-center md:text-left
                                ${isCurrent ? 'bg-yellow-500 text-black font-bold' : ''}
                                ${isAchieved ? 'text-gray-500' : 'text-white'}
                            `}>
                                <span className="font-bold text-yellow-300 mr-2">{level + 1}</span> {amount}
                            </li>
                        );
                    })}
                </ul>
            </aside>
        </div>
    );
};

export default App;