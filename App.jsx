import React, { useState, useEffect, useRef, useCallback, createContext, useContext, useMemo} from 'react';
import YouTube from 'react-youtube';
import { supabase } from './supabase'; 
import logoSoundly from './assets/logo.png';
// Añade esta importación
import { toPng } from 'html-to-image';
import QueueSidebar from './components/QueueSidebar';
import { 
  // ... otros iconos existentes
  Music, FolderOpen // Agrega estos dos
} from 'lucide-react'; 
import { 
  Play, Pause, SkipBack, SkipForward, Search, 
  Volume2, ListMusic, Plus, Home, Library,
  User, Clock, Settings, Upload, 
  Heart, Loader, Edit3, LogOut, Shuffle, BarChart3, Camera,
  ListPlus, MoreHorizontal, Check, X, Disc, TrendingUp,
  Info, Crown, Gift, DollarSign, Tv, ExternalLink, Lock,
  Trash2, Globe, Trophy, Coins, CalendarCheck, Zap, Palette, PaintBucket,
  Users, UserPlus, UserMinus, UsersRound, Eye, EyeOff, Headphones, Mic2, Share2, Download,
} from 'lucide-react';


const PLAYER_OPTS = { height: '0', width: '0', playerVars: { autoplay: 1, controls: 0 }};
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const YT_API_KEY = 'AIzaSyDCmyfDoq3M-Zp_qmuvGtcw2U2g_rOM5cA'; 
// --- SISTEMA DE ROTACIÓN OPTIMIZADO (6 APIs - 1 cada 4 Horas) ---
const API_KEYS_ROTATION = [
    'AIzaSyDk8Gad8jGUTxnrBFKMNUTPFGaGzmtbInw', // 00:00 a 03:59 (API 1)
    'AIzaSyCi1e-nr26jdkGL6q9LHDVryPfyzwtU3Pk', // 04:00 a 07:59 (API 2)
    'AIzaSyDCmyfDoq3M-Zp_qmuvGtcw2U2g_rOM5cA', // 08:00 a 11:59 (API 3)
    'AIzaSyBbnwCIWhfwqO45TCYA01N7IWpOk2MBrf8', // 12:00 a 15:59 (API 4)
    'AIzaSyBHti04shs1icPqBql9Sp9Td63pl0FJqPI', // 16:00 a 19:59 (API 5)
    'AIzaSyCRJZdxeL7fwC2QMCuBSl8Kx8fQp4udsao', // 20:00 a 23:59 (API 6)
    'AIzaSyDWMNPFB7jyoXUlNZ6Pnn6NuxCNOTnX6o0'  // Extra/Backup
];

const getYouTubeApiKey = () => {
    const hour = new Date().getHours();
    // Dividimos la hora entre 4 para obtener el índice (0, 1, 2, 3, 4, 5)
    const index = Math.floor(hour / 4); 
    return API_KEYS_ROTATION[index] || API_KEYS_ROTATION[0];
};

// --- NUEVO COMPONENTE: VISTA DE GRUPOS ---
const GroupsView = React.memo(({ session, supabase, setView, setToast, userStats, fetchData, onSelectGroup }) => {
    const [myGroups, setMyGroups] = useState([]);
    const [isCreating, setIsCreating] = useState(false);
    const [isJoining, setIsJoining] = useState(false);
    
    const [newGroupName, setNewGroupName] = useState('');
    const [newGroupPass, setNewGroupPass] = useState('');
    const [joinCode, setJoinCode] = useState('');
    const [joinPass, setJoinPass] = useState('');

    useEffect(() => {
        const fetchMyGroups = async () => {
            const { data } = await supabase.from('group_members').select('group_id, groups(*)').eq('user_id', session.user.id);
            if(data) setMyGroups(data.map(d => d.groups));
        };
        fetchMyGroups();
    }, [session, supabase]);

    const handleCreateGroup = async (e) => {
        e.preventDefault();
        
        // --- NUEVO: VALIDACIÓN MÁXIMO 3 GRUPOS ---
        if (myGroups.length >= 3) {
            return setToast("Has alcanzado el límite máximo de 3 grupos.");
        }

        if ((userStats.soundly_points || 0) < 500) return setToast("Necesitas 500 SP para crear un grupo.");
        
        const code = Math.random().toString(36).substring(2, 8).toUpperCase();
        const { data: groupData, error } = await supabase.from('groups').insert([{ name: newGroupName, owner_id: session.user.id, join_code: code, password: newGroupPass }]).select().single();
        
        if (error) return alert(error.message);
        
        await supabase.from('group_members').insert([{ group_id: groupData.id, user_id: session.user.id }]);
        await supabase.from('profiles').update({ soundly_points: userStats.soundly_points - 500 }).eq('id', session.user.id);
        
        setToast("Grupo creado con éxito"); 
        setIsCreating(false); 
        fetchData(session.user.id); 
        onSelectGroup(groupData);
    };

    // --- NUEVO: LÓGICA PARA UNIRSE CON VALIDACIÓN ---
    const handleJoinGroup = async (e) => {
        e.preventDefault();
        
        // 1. Validar límite
        if (myGroups.length >= 3) {
            return setToast("Has alcanzado el límite máximo de 3 grupos.");
        }

        // 2. Buscar grupo
        const { data: group, error } = await supabase.from('groups').select('*').eq('join_code', joinCode).single();
        if (error || !group) return setToast("Código de grupo inválido");

        // 3. Validar contraseña
        if (group.password && group.password !== joinPass) return setToast("Contraseña incorrecta");

        // 4. Validar si ya es miembro
        const isMember = myGroups.some(g => g.id === group.id);
        if (isMember) return setToast("Ya eres miembro de este grupo");

        // 5. Unirse
        await supabase.from('group_members').insert([{ group_id: group.id, user_id: session.user.id }]);
        setToast("Te has unido al grupo");
        setIsJoining(false);
        onSelectGroup(group);
    };

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
                <div>
                    <h2 className="text-3xl font-black text-white tracking-tight">Mis Grupos ({myGroups.length}/3)</h2>
                    <p className="text-gray-400 text-sm">Gestiona tus comunidades y comparte música.</p>
                </div>
                <div className="flex gap-3 w-full md:w-auto">
                    <button onClick={()=>setIsJoining(!isJoining)} className="flex-1 md:flex-none bg-white/5 hover:bg-white/10 border border-white/10 px-6 py-2.5 rounded-xl font-bold text-sm transition-all active:scale-95">
                        Unirse
                    </button>
                    <button onClick={()=>setIsCreating(!isCreating)} className="flex-1 md:flex-none bg-[#0a1f3a] hover:bg-blue-600 shadow-lg shadow-blue-900/20 px-6 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-95">
                        <Plus size={18}/> Crear Grupo
                    </button>
                </div>
            </div>

            {/* Formulario de Creación/Unión */}
            {(isCreating || isJoining) && (
                <div className="bg-[#121212] border border-white/5 p-6 rounded-2xl mb-8 shadow-2xl animate-in zoom-in-95 duration-200">
                    <h3 className="text-xl font-bold mb-4 text-white flex items-center gap-2">
                        {isCreating ? <Plus className="text-blue-400"/> : <Lock className="text-green-400"/>}
                        {isCreating ? 'Configurar nuevo grupo' : 'Introducir credenciales de grupo'}
                    </h3>
                    <form onSubmit={isCreating ? handleCreateGroup : handleJoinGroup} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <input required placeholder={isCreating ? "Nombre del grupo" : "Código de unión"} value={isCreating ? newGroupName : joinCode} onChange={e=>isCreating?setNewGroupName(e.target.value):setJoinCode(e.target.value.toUpperCase())} className="bg-white/5 border border-white/10 p-3 rounded-xl text-white outline-none focus:border-blue-500 transition-colors"/>
                        <input required type="password" placeholder="Contraseña de acceso" value={isCreating ? newGroupPass : joinPass} onChange={e=>isCreating?setNewGroupPass(e.target.value):setJoinPass(e.target.value)} className="bg-white/5 border border-white/10 p-3 rounded-xl text-white outline-none focus:border-blue-500 transition-colors"/>
                        <button className={`md:col-span-2 py-3 rounded-xl font-bold transition-all ${isCreating ? 'bg-[#0a1f3a] hover:bg-blue-600' : 'bg-green-700 hover:bg-green-600'}`}>
                            {isCreating ? 'Confirmar y Pagar 500 SP' : 'Acceder al Grupo'}
                        </button>
                    </form>
                </div>
            )}

            {/* Grid de Grupos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {myGroups.map(g => (
                    <div key={g.id} onClick={()=>onSelectGroup(g)} className="group relative bg-gradient-to-b from-white/10 to-transparent p-[1px] rounded-2xl cursor-pointer transition-all hover:scale-[1.02]">
                        <div className="bg-[#121212] p-5 rounded-2xl h-full flex flex-col gap-4">
                            <div className="flex items-center gap-4">
                                <div className="relative">
                                    <img src={g.avatar_url || "https://via.placeholder.com/150/0a1f3a/ffffff?text=G"} className="w-16 h-16 rounded-xl object-cover shadow-xl group-hover:rotate-3 transition-transform duration-500"/>
                                    <div className="absolute -bottom-1 -right-1 bg-blue-500 p-1 rounded-lg border-2 border-[#121212]"><Users size={12}/></div>
                                </div>
                                <div className="flex-1 overflow-hidden">
                                    <h3 className="font-black text-lg text-white truncate group-hover:text-blue-400 transition-colors">{g.name}</h3>
                                    <div className="flex items-center gap-2 text-xs font-bold text-gray-500">
                                        <SoundlyCoin size={12}/> {g.total_group_points} PUNTOS
                                    </div>
                                </div>
                            </div>
                            <div className="mt-auto flex justify-between items-center text-[10px] uppercase tracking-widest font-black text-gray-600">
                                <span>Código: {g.join_code}</span>
                                <span className="group-hover:text-blue-500 transition-colors">Entrar →</span>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
});
// --- HELPER PARA TRUNCAR TEXTO (Letras) ---
const truncateText = (text, maxLength) => {
    if (!text) return "";
    if (text.length <= maxLength) return text;
    return text.substr(0, maxLength).trim() + "\u2026"; // Añade '...'
};

const ShareModal = ({ song, isOpen, onClose }) => {
    const [isGenerating, setIsGenerating] = useState(false);
    const cardRef = useRef(null);

    if (!isOpen || !song) return null;

    const { song: cleanTitle, artist: cleanArtist } = cleanTrackInfo(song.title, song.channel);
    const displayTitle = cleanTitle || song.title;
    const displayArtist = cleanArtist || song.channel;

    const handleNativeShare = async () => {
        setIsGenerating(true);
        try {
            if (cardRef.current === null) return;
            const dataUrl = await toPng(cardRef.current, {
                cacheBust: true,
                pixelRatio: 3,
                backgroundColor: '#000000', 
            });
            const blob = await (await fetch(dataUrl)).blob();
            const file = new File([blob], `Soundly_Story.png`, { type: "image/png" });

            if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({ files: [file] });
            } else {
                alert("Tu dispositivo no soporta compartir imagen directamente. Usa 'Descargar'.");
            }
        } catch (err) {
            console.error('Error al compartir:', err);
        } finally {
            setIsGenerating(false);
        }
    };

    const handleDownload = async () => {
        if (cardRef.current === null) return;
        setIsGenerating(true);
        try {
            const dataUrl = await toPng(cardRef.current, {
                cacheBust: true,
                pixelRatio: 3,
                backgroundColor: '#000000',
            });
            const link = document.createElement('a');
            link.download = `Soundly_${displayTitle}.png`;
            link.href = dataUrl;
            link.click();
        } catch (err) {
            console.error('Error generando imagen:', err);
        } finally {
            setIsGenerating(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl animate-in fade-in duration-200">
            <style>
                {`@import url('https://fonts.googleapis.com/css2?family=League+Spartan:wght@700;800;900&display=swap');`}
            </style>

            <div className="bg-[#121212] border border-white/10 rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
                
                <div className="flex items-center justify-between p-4 border-b border-white/5 bg-[#121212]">
                    <h3 className="text-white font-bold text-sm flex items-center gap-2">
                        <Share2 size={16} className="text-blue-500" />
                        Crear Historia
                    </h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-white bg-white/5 p-2 rounded-full transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <div className="p-6 overflow-y-auto flex-1 flex flex-col items-center justify-center bg-[#0a0a0a]">
                    
                    {/* --- TARJETA VISUAL --- */}
                    <div 
                        ref={cardRef}
                        className="relative w-full aspect-[9/16] bg-black flex flex-col items-center overflow-hidden rounded-2xl shadow-2xl select-none border border-white/5"
                    >
                        {/* FONDO AMBIENTAL */}
                        <div className="absolute inset-0 z-0">
                            <img 
                                src={song.img.replace('hqdefault', 'maxresdefault')} 
                                className="w-full h-full object-cover opacity-60 blur-[60px] scale-125"
                                crossOrigin="anonymous" 
                                alt=""
                            />
                            <div className="absolute inset-0 bg-black/40" />
                        </div>

                        {/* CONTENIDO */}
                        <div className="relative z-10 w-full h-full flex flex-col items-center">
                            
                            {/* IMAGEN PRINCIPAL (Arriba) */}
                            <div className="mt-20 mx-auto w-72 h-72 shadow-[0_30px_60px_-15px_rgba(0,0,0,0.8)] rounded-xl overflow-hidden">
                                <img 
                                    src={song.img.replace('hqdefault', 'maxresdefault')} 
                                    className="w-full h-full object-cover"
                                    crossOrigin="anonymous"
                                    alt="Cover"
                                />
                            </div>

                            {/* TEXTOS (Bloque compacto) */}
                            <div className="mt-5 px-6 text-center flex flex-col items-center w-full">
                                <h2 
                                    className="text-4xl text-white leading-[0.9] drop-shadow-xl line-clamp-2 w-full"
                                    style={{ fontFamily: "'League Spartan', sans-serif", fontWeight: 900 }}
                                >
                                    {displayTitle}
                                </h2>

                                <p 
                                    className="mt-1 text-white/50 text-lg font-bold tracking-tight truncate max-w-full"
                                    style={{ fontFamily: "'League Spartan', sans-serif" }}
                                >
                                    {displayArtist}
                                </p>
                            </div>

{/* LOGO SOUNDLY (0.5cm del borde inferior aprox) */}
<div className="absolute bottom-[0px] left-0 right-0 flex justify-center">
    <span 
        className="text-2xl text-white/30 drop-shadow-sm"
        style={{ 
            fontFamily: "'League Spartan', sans-serif", 
            fontWeight: 800,
            letterSpacing: '-0.5px' // Ajuste fino: juntas pero legibles
        }}
    >
        Soundly
    </span>
</div>

                        </div>
                    </div>
                </div>

                {/* Footer Botones */}
                <div className="p-4 border-t border-white/5 bg-[#121212] grid grid-cols-2 gap-3">
                    <button 
                        onClick={handleNativeShare}
                        disabled={isGenerating}
                        className="flex items-center justify-center gap-2 px-4 py-3 bg-white/5 hover:bg-white/10 text-white rounded-xl font-bold text-xs transition-colors border border-white/5"
                    >
                        {isGenerating ? <Loader size={16} className="animate-spin"/> : <Share2 size={16} />}
                        Compartir
                    </button>
                    
                    <button 
                        onClick={handleDownload}
                        disabled={isGenerating}
                        className="flex items-center justify-center gap-2 px-4 py-3 bg-[#0a1f3a] hover:bg-blue-600 text-white rounded-xl font-bold text-xs shadow-lg shadow-blue-900/20 active:scale-95 disabled:opacity-50 transition-all"
                    >
                        <Download size={16} />
                        Descargar
                    </button>
                </div>
            </div>
        </div>
    );
};

// --- NUEVO COMPONENTE: DETALLE DE GRUPO ---
const GroupDetailView = React.memo(({ group, session, supabase, onBack, userStats, fetchData, playSong, setToast }) => {
    const [activeTab, setActiveTab] = useState('playlist'); 
    const [members, setMembers] = useState([]);
    const [playlist, setPlaylist] = useState([]);
    const [searchQ, setSearchQ] = useState('');
    const [results, setResults] = useState([]);
    const [points, setPoints] = useState(50);
    const [currentGroupData, setCurrentGroupData] = useState(group);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    
    // Estado para ver/ocultar contraseña
    const [showPass, setShowPass] = useState(false);

    const loadData = useCallback(async () => {
        const { data: g } = await supabase.from('groups').select('*').eq('id', group.id).single();
        if(g) setCurrentGroupData(g);
        
        const { data: m } = await supabase.from('group_members').select('*, profiles(username, avatar_url, soundly_points)').eq('group_id', group.id).order('contributed_points', { ascending: false });
        if(m) setMembers(m);
        
        const { data: p } = await supabase.from('group_playlist_songs').select('*').eq('group_id', group.id).order('added_at', { ascending: false });
        if(p) setPlaylist(p);
    }, [group.id, supabase]);
    
    useEffect(() => { loadData(); }, [loadData]);
	

    // --- NUEVO: FUNCION PARA CAMBIAR NOMBRE (200 PUNTOS) ---
    const handleUpdateName = async () => {
        const COST = 200;
        if ((currentGroupData.total_group_points || 0) < COST) {
            return setToast(`Se necesitan ${COST} SP del grupo para cambiar el nombre.`);
        }

        const newName = prompt("Introduce el nuevo nombre del grupo:");
        if (!newName || newName.trim().length === 0) return;
        if (newName === currentGroupData.name) return;

        if (!window.confirm(`Cambiar el nombre a "${newName}" costará ${COST} puntos del grupo. ¿Continuar?`)) return;

        const { error } = await supabase.from('groups').update({ 
            name: newName,
            total_group_points: currentGroupData.total_group_points - COST
        }).eq('id', group.id);

        if (!error) {
            setToast("Nombre actualizado correctamente.");
            loadData();
        } else {
            setToast("Error al actualizar nombre.");
        }
    };

    // --- NUEVO: FUNCION PARA CAMBIAR CONTRASEÑA (5000 PUNTOS) ---
    const handleUpdatePassword = async () => {
        const COST = 5000;
        if ((currentGroupData.total_group_points || 0) < COST) {
            return setToast(`Se necesitan ${COST} SP del grupo para cambiar la contraseña.`);
        }

        const newPass = prompt("Introduce la nueva contraseña para el grupo:");
        if (!newPass) return; 

        if (!window.confirm(`Cambiar la contraseña costará ${COST} puntos del grupo. ¿Continuar?`)) return;

        const { error } = await supabase.from('groups').update({ 
            password: newPass,
            total_group_points: currentGroupData.total_group_points - COST
        }).eq('id', group.id);

        if (!error) {
            setToast("Contraseña actualizada correctamente.");
            loadData();
        } else {
            setToast("Error al actualizar contraseña.");
        }
    };

    // Subir foto
    const handleGroupPhotoUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        const PHOTO_COST = 375;
        if ((currentGroupData.total_group_points || 0) < PHOTO_COST) {
            return setToast(`Necesitas ${PHOTO_COST} SP del grupo para cambiar la foto.`);
        }

        if (!window.confirm(`Esta acción costará ${PHOTO_COST} puntos del saldo del GRUPO. ¿Continuar?`)) return;

        setUploadingPhoto(true);

        try {
            const fileName = `group_cover_${group.id}_${Date.now()}`;
            const { error: uploadError } = await supabase.storage.from('avatars').upload(fileName, file);
            if (uploadError) throw uploadError;

            const { data: publicUrlData } = supabase.storage.from('avatars').getPublicUrl(fileName);
            const finalUrl = `${publicUrlData.publicUrl}?t=${Date.now()}`;

            const { error: updateError } = await supabase.from('groups').update({ 
                avatar_url: finalUrl,
                total_group_points: (currentGroupData.total_group_points - PHOTO_COST)
            }).eq('id', group.id);

            if (updateError) throw updateError;

            setToast(`Foto actualizada. Se descontaron ${PHOTO_COST} SP.`);
            loadData();
        } catch (error) {
            console.error(error);
            setToast("Error al subir imagen: " + error.message);
        } finally {
            setUploadingPhoto(false);
        }
    };

    const copyInvite = () => {
        const text = `Únete a mi grupo "${currentGroupData.name}" en Soundly \nCódigo: ${currentGroupData.join_code}\nContraseña: ${currentGroupData.password || 'Sin contraseña'}`;
        navigator.clipboard.writeText(text);
        setToast("Invitación copiada al portapapeles");
    };

    const getMemberStats = (userId) => {
        const songsAddedCount = playlist ? playlist.filter(p => p.added_by === userId).length : 0;
        const memberData = members.find(m => m.user_id === userId);
        const minutesListened = memberData?.minutes_listened || 0; 
        return { songsAddedCount, minutesListened };
    };

    const maxSongs = members.length > 0 ? Math.max(...members.map(m => playlist.filter(p => p.added_by === m.user_id).length), 0) : 0;
    const maxMinutes = members.length > 0 ? Math.max(...members.map(m => m.minutes_listened || 0), 0) : 0;

    const handleSearch = async (e) => {
        if (e) e.preventDefault();
        if (!searchQ.trim()) return;
        try {
            const res = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=6&q=${encodeURIComponent(searchQ)}&key=${YT_API_KEY}`);
            const data = await res.json();
            setResults((data.items || []).map(i => ({
                videoId: i.id.videoId,
                title: i.snippet.title,
                img: i.snippet.thumbnails.high.url,
                channel: i.snippet.channelTitle
            })));
        } catch (error) {
            setToast("Error al buscar música");
        }
    };

    // --- IMPORTANTE: MODIFICADO PARA INCLUIR group_id AL REPRODUCIR ---
    const handlePlayGroupSong = (s) => {
        // Al reproducir, le pasamos group_id: group.id para que el AppContent sepa sumar minutos
        playSong({ ...s, group_id: group.id }, playlist);
    };

    const addSongToGroup = async (s) => {
        const { error } = await supabase.from('group_playlist_songs').insert([{
            group_id: group.id,
            video_id: s.videoId,
            title: s.title,
            channel: s.channel,
            img: s.img,
            added_by: session.user.id,
            added_by_username: userStats.username
        }]);

        if (!error) {
            setToast("¡Canción añadida!");
            setResults([]);
            setSearchQ('');
            loadData();
        }
    };

    const handleDonate = async () => {
        const amount = parseInt(points);
        if (isNaN(amount) || amount <= 0) return setToast("Cantidad inválida");
        if ((userStats.soundly_points || 0) < amount) return setToast("No tienes suficientes Soundly Points");

        const { error: err1 } = await supabase.from('profiles').update({ soundly_points: userStats.soundly_points - amount }).eq('id', session.user.id);
        if(err1) return;

        await supabase.from('groups').update({ total_group_points: (currentGroupData.total_group_points || 0) + amount }).eq('id', group.id);

        const myMemberRecord = members.find(m => m.user_id === session.user.id);
        await supabase.from('group_members').update({ contributed_points: (myMemberRecord?.contributed_points || 0) + amount }).eq('group_id', group.id).eq('user_id', session.user.id);

        setToast(`Has donado ${amount} SP al grupo`);
        fetchData(session.user.id); 
        loadData(); 
    };

    return (
        <div className="animate-in fade-in duration-500 pb-20">
            {/* Header Pro */}
            <div className="relative h-64 rounded-3xl overflow-hidden mb-8 shadow-2xl border border-white/5">
                <img src={currentGroupData.avatar_url || "https://images.unsplash.com/photo-1514525253361-bee0473391d1?q=80&w=1000&auto=format&fit=crop"} className="absolute inset-0 w-full h-full object-cover blur-sm brightness-50 scale-105"/>
                <div className="absolute inset-0 bg-gradient-to-t from-[#0a1f3a] via-transparent to-transparent"/>
                <button onClick={onBack} className="absolute top-6 left-6 z-20 bg-black/40 hover:bg-black/60 p-2 rounded-full backdrop-blur-md transition-all"><SkipBack size={24}/></button>

                <div className="absolute bottom-8 left-8 right-8 flex items-end gap-6 z-10">
                    <div className="relative group">
                        <img src={currentGroupData.avatar_url || "https://via.placeholder.com/150/0a1f3a/ffffff?text=G"} className="w-32 h-32 md:w-40 md:h-40 rounded-2xl object-cover shadow-2xl border-4 border-white/10"/>
                        <label className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 cursor-pointer text-white rounded-2xl transition-opacity">
                            {uploadingPhoto ? <Loader className="animate-spin"/> : <Edit3 size={32}/>}
                            <span className="text-[10px] mt-2 font-bold text-center px-2">375 Puntos</span>
                            <input type="file" className="hidden" onChange={handleGroupPhotoUpload} accept="image/*" disabled={uploadingPhoto}/>
                        </label>
                    </div>
                    
                    <div className="flex-1 pb-2 text-white">
                        <div className="flex items-center gap-2 mb-2">
                            <span className="bg-blue-500 text-[10px] font-black px-2 py-0.5 rounded uppercase">Grupo</span>
                            <span className="text-white/60 text-xs font-bold flex items-center gap-1"><Lock size={10}/> {currentGroupData.join_code}</span>
                        </div>
                        {/* BOTÓN EDITAR NOMBRE */}
                        <div className="flex items-center gap-3 group/editname">
                            <h1 className="text-4xl md:text-6xl font-black tracking-tighter mb-2 truncate">{currentGroupData.name}</h1>
                            <button onClick={handleUpdateName} className="opacity-0 group-hover/editname:opacity-100 transition-opacity bg-white/10 hover:bg-white/20 p-2 rounded-full" title="Cambiar nombre (200 Puntos)">
                                <Edit3 size={18} className="text-white"/>
                            </button>
                        </div>
                        
                        <div className="flex items-center gap-4 text-sm font-bold text-blue-200/80">
                            <span className="flex items-center gap-1"><Users size={16}/> {members.length} Miembros</span>
                            <span className="flex items-center gap-1"><SoundlyCoin size={16}/> {currentGroupData.total_group_points} Puntos</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Nav Tabs */}
            <div className="flex gap-2 mb-8 bg-white/5 p-1.5 rounded-2xl w-fit border border-white/5 backdrop-blur-xl">
                {['playlist', 'members', 'donate'].map(tab => (
                    <button key={tab} onClick={()=>setActiveTab(tab)} className={`px-6 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest transition-all ${activeTab === tab ? 'bg-[#0a1f3a] text-white shadow-lg shadow-blue-900/40' : 'text-gray-500 hover:text-white'}`}>
                        {tab === 'playlist' ? 'Música' : tab === 'members' ? 'Ranking' : 'Aportar'}
                    </button>
                ))}
            </div>

            <div className="bg-[#121212]/50 border border-white/5 rounded-3xl p-6 backdrop-blur-sm min-h-[400px]">
                {activeTab === 'playlist' && (
                    <div className="space-y-6">
                        {/* PANEL DE INVITACIÓN (CONTRASEÑA + LINK) */}
                        <div className="bg-gradient-to-r from-blue-900/20 to-purple-900/20 border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center gap-4 text-sm">
                                <div className="flex flex-col">
                                    <span className="text-[10px] uppercase text-gray-500 font-bold tracking-widest">Código</span>
                                    <span className="font-mono text-xl text-white font-bold tracking-widest select-all">{currentGroupData.join_code}</span>
                                </div>
                                <div className="w-[1px] h-8 bg-white/10 mx-2"></div>
                                <div className="flex flex-col">
                                    <span className="text-[10px] uppercase text-gray-500 font-bold tracking-widest flex items-center gap-1">
                                        Contraseña
                                        {/* BOTÓN EDITAR CONTRASEÑA */}
                                        <button onClick={handleUpdatePassword} className="text-gray-400 hover:text-white ml-1" title="Cambiar contraseña (5000 Puntos)">
                                            <Edit3 size={10}/>
                                        </button>
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <span className="font-mono text-lg text-white font-bold">{showPass ? currentGroupData.password : '•••••••'}</span>
                                        <button onClick={() => setShowPass(!showPass)} className="text-gray-400 hover:text-white transition-colors">
                                            {showPass ? <EyeOff size={14}/> : <Eye size={14}/>}
                                        </button>
                                    </div>
                                </div>
                            </div>
                            <button onClick={copyInvite} className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all active:scale-95">
                                <ExternalLink size={14}/> Copiar Invitación
                            </button>
                        </div>

                        <form onSubmit={handleSearch} className="flex gap-3">
                            <div className="relative flex-1">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={18}/>
                                <input value={searchQ} onChange={e=>setSearchQ(e.target.value)} className="w-full bg-white/5 border border-white/10 pl-12 pr-4 py-3 rounded-xl text-white outline-none focus:border-blue-500" placeholder="Añade música a la playlist grupal..."/>
                            </div>
                            <button type="submit" className="bg-white text-black font-black px-6 rounded-xl text-sm hover:scale-95 transition-transform">Buscar</button>
                        </form>

                        {results.length > 0 && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 bg-blue-900/10 p-4 rounded-2xl border border-blue-500/20">
                                {results.map((s, i) => (
                                    <div key={i} onClick={() => addSongToGroup(s)} className="flex items-center gap-3 p-2 hover:bg-white/5 rounded-lg cursor-pointer group">
                                        <img src={s.img} className="w-10 h-10 rounded object-cover"/>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-bold text-white truncate">{s.title}</p>
                                        </div>
                                        <Plus size={18} className="text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity"/>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="space-y-1">
                            {playlist.length === 0 ? (
                                <p className="text-center text-gray-500 py-10 font-bold">La playlist está vacía. ¡Busca una canción arriba!</p>
                            ) : (
                                playlist.map((s, i) => (
                                    // Usamos la nueva función handlePlayGroupSong
                                    <div key={i} onClick={() => handlePlayGroupSong(s)} className="group flex items-center gap-4 p-3 rounded-xl hover:bg-white/5 transition-all cursor-pointer">
                                        <span className="w-5 text-center text-gray-500 font-mono text-sm">{i+1}</span>
                                        <img src={s.img} className="w-12 h-12 rounded-lg object-cover"/>
                                        <div className="flex-1 min-w-0">
                                            <h4 className="font-bold text-white truncate">{s.title}</h4>
                                            <p className="text-xs text-gray-500 font-medium">Por: <span className="text-blue-400">{s.added_by_username}</span></p>
                                        </div>
                                        <Play size={20} className="text-blue-400 opacity-0 group-hover:opacity-100 fill-blue-400 transition-all"/>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                )}

                {activeTab === 'members' && (
                    <div className="space-y-3">
                        <div className="flex justify-between items-center mb-4 px-2">
                            <h3 className="text-xl font-bold text-white">Ranking del Grupo</h3>
                            <p className="text-xs text-gray-400">Ordenado por contribución</p>
                        </div>
                        {members.map((m, i) => {
                            const stats = getMemberStats(m.user_id);
                            const isTopDJ = stats.songsAddedCount > 0 && stats.songsAddedCount === maxSongs;
                            const isTopListener = stats.minutesListened > 0 && stats.minutesListened === maxMinutes;

                            return (
                                <div key={i} className="bg-white/5 rounded-2xl border border-white/5 p-4 flex flex-col md:flex-row items-center gap-4 transition-all hover:bg-white/10">
                                    <div className="flex items-center gap-4 w-full md:w-auto">
                                        <span className={`text-xl font-black w-8 text-center ${i === 0 ? 'text-yellow-400' : 'text-gray-600'}`}>#{i+1}</span>
                                        <div className="relative">
                                            <img src={m.profiles.avatar_url || `https://ui-avatars.com/api/?name=${m.profiles.username}`} className="w-12 h-12 rounded-full border-2 border-white/10"/>
                                            {isTopDJ && <div className="absolute -top-2 -right-2 bg-blue-500 p-1 rounded-full border-2 border-[#121212] z-10" title="Más canciones"><Disc size={10} className="text-white"/></div>}
                                            {isTopListener && <div className="absolute -bottom-2 -right-2 bg-purple-500 p-1 rounded-full border-2 border-[#121212] z-10" title="Más tiempo escuchado"><Headphones size={10} className="text-white"/></div>}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <h4 className="font-black text-white truncate text-lg">{m.profiles.username}</h4>
                                            {i === 0 && <span className="text-[10px] bg-yellow-400/20 text-yellow-400 px-2 py-0.5 rounded font-bold uppercase">Líder</span>}
                                        </div>
                                    </div>

                                    {/* Estadísticas Detalladas */}
                                    <div className="flex items-center justify-between w-full md:flex-1 gap-4 md:gap-8 bg-black/20 p-3 rounded-xl mt-2 md:mt-0">
                                        
                                        <div className="flex flex-col items-center flex-1">
                                            <span className="text-green-400 font-black text-lg">+{m.contributed_points}</span>
                                            <span className="text-[9px] uppercase text-gray-500 font-bold flex items-center gap-1"><SoundlyCoin size={10}/> Puntos</span>
                                        </div>

                                        <div className="w-[1px] h-8 bg-white/10"></div>

                                        <div className="flex flex-col items-center flex-1">
                                            <span className="text-blue-400 font-black text-lg">{stats.songsAddedCount}</span>
                                            <span className="text-[9px] uppercase text-gray-500 font-bold flex items-center gap-1"><ListMusic size={10}/> Canciones</span>
                                        </div>

                                        <div className="w-[1px] h-8 bg-white/10"></div>

                                        <div className="flex flex-col items-center flex-1">
                                            {/* Aquí se mostrarán los minutos actualizados correctamente */}
                                            <span className="text-purple-400 font-black text-lg">{stats.minutesListened}m</span>
                                            <span className="text-[9px] uppercase text-gray-500 font-bold flex items-center gap-1"><Clock size={10}/> Tiempo</span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {activeTab === 'donate' && (
                    <div className="max-w-md mx-auto text-center py-12">
                        <div className="bg-blue-500/10 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6"><Coins size={40} className="text-blue-400"/></div>
                        <h3 className="text-2xl font-black text-white mb-2">Potencia tu Grupo</h3>
                        <p className="text-gray-400 mb-8 text-sm px-6">Tus Soundly Points personales se sumarán al ranking del grupo.</p>
                        <div className="flex flex-col gap-4">
                            <input type="number" value={points} onChange={e=>setPoints(e.target.value)} className="bg-white/5 border-2 border-white/10 p-4 rounded-2xl text-center text-2xl font-black text-white focus:border-blue-500 outline-none"/>
                            <button onClick={handleDonate} className="bg-gradient-to-r from-blue-600 to-blue-800 p-4 rounded-2xl font-black text-white shadow-xl hover:scale-[1.02] active:scale-95 transition-all">
                                CONFIRMAR DONACIÓN
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
});
const SecurityCaptcha = ({ onVerify, onCancel }) => {
  const [tiles, setTiles] = useState([]);
  const [selectedIndices, setSelectedIndices] = useState([]);
  const [status, setStatus] = useState('idle'); // 'idle', 'error', 'success'

  // Pool de iconos para variedad
  const iconsPool = [Music, Heart, Star, Zap, Moon, Sun, Coffee, Camera, Bell, Anchor, Disc, Headphones];

  const generatePuzzle = useCallback(() => {
    const shuffledPool = [...iconsPool].sort(() => 0.5 - Math.random());
    const targetIcon = shuffledPool[0];
    const distractions = shuffledPool.slice(1, 8);
    
    let puzzleItems = [targetIcon, targetIcon, ...distractions];
    const puzzleData = puzzleItems.map((Icon, index) => ({
      id: Math.random(),
      icon: Icon,
      type: Icon === targetIcon ? 'target' : 'distraction',
      rotation: Math.floor(Math.random() * 4) * 90
    }));

    setTiles(puzzleData.sort(() => 0.5 - Math.random()));
    setSelectedIndices([]);
    setStatus('idle');
  }, []);

  useEffect(() => { generatePuzzle(); }, [generatePuzzle]);

  const handleTileClick = (index) => {
    if (status === 'success' || selectedIndices.includes(index)) return;

    const newSelection = [...selectedIndices, index];
    setSelectedIndices(newSelection);

    if (newSelection.length === 2) {
      const tile1 = tiles[newSelection[0]];
      const tile2 = tiles[newSelection[1]];

      if (tile1.type === 'target' && tile2.type === 'target') {
        setStatus('success');
        setTimeout(() => onVerify(), 800);
      } else {
        setStatus('error');
        setTimeout(() => {
          setSelectedIndices([]);
          setStatus('idle');
        }, 800);
      }
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[100] backdrop-blur-md p-4">
      <div className="bg-[#0f172a] border border-white/10 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
        <div className="text-center mb-6">
          <h3 className="text-xl font-bold text-white italic">Verificación Humana</h3>
          <p className="text-sm text-gray-400 mt-2">Selecciona las 2 imágenes que son iguales</p>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-6">
          {tiles.map((tile, idx) => {
            const isSelected = selectedIndices.includes(idx);
            const Icon = tile.icon;
            return (
              <button
                key={tile.id}
                onClick={() => handleTileClick(idx)}
                className={`aspect-square rounded-xl border-2 flex items-center justify-center transition-all 
                  ${isSelected ? (status === 'error' ? 'border-red-500 bg-red-500/20' : status === 'success' ? 'border-green-500 bg-green-500/20' : 'border-blue-500 bg-blue-500/20') : 'border-white/5 hover:border-white/20'}`}
              >
                <Icon size={28} className="text-gray-300" style={{ transform: `rotate(${tile.rotation}deg)` }} />
              </button>
            );
          })}
        </div>
        <button onClick={onCancel} className="w-full py-2 text-gray-500 hover:text-white text-sm transition-colors">Cancelar</button>
      </div>
    </div>
  );
};
// --- TEMA ÚNICO (AZUL SOUNDLY) ---
const SOUNDLY_THEME = {
    id: 'blue',
    name: 'Azul Soundly',
    text: 'text-blue-500',
    bg: 'bg-blue-600',
    bg_hover: 'hover:bg-blue-500',
    text_hover: 'hover:text-blue-400',
    border: 'border-blue-500',
    gradient: 'from-blue-600 to-blue-800',
    hex: '#0a1f3a'
};

const ThemeContext = createContext();
const useTheme = () => useContext(ThemeContext);

// --- COMPONENTES UI INDEPENDIENTES ---

// Icono de la moneda Soundly Points
const SoundlyCoin = ({ size = 20, className = "" }) => (
    <div className={`relative inline-flex items-center justify-center text-[#0a1f3a] ${className}`} style={{ width: size, height: size }}>
        <div className="absolute inset-0 bg-[#0a1f3a]/20 rounded-full blur-[2px]"></div>
        <Coins size={size} fill="currentColor" className="text-[#0a1f3a] drop-shadow-sm" />
        <span className="absolute inset-0 flex items-center justify-center font-bold text-white text-[10px] select-none" style={{ fontSize: size * 0.4 }}>S</span>
    </div>
);

// --- NUEVO COMPONENTE DE AUTENTICACIÓN MEJORADO ---
const AuthScreen = ({ supabase }) => {
    const [loading, setLoading] = useState(false);
    const [isSignUp, setIsSignUp] = useState(false);
    
    // Estados del formulario
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [birthDate, setBirthDate] = useState('');
    const [termsAccepted, setTermsAccepted] = useState(false);

    const handleAuth = async (e) => {
        e.preventDefault();
        setLoading(true);
        
        try {
            if (isSignUp) {
                // Validaciones extra para registro
                if (!termsAccepted) throw new Error("Debes aceptar los Términos y Condiciones para continuar.");
                if (!firstName || !lastName) throw new Error("Por favor completa tu nombre y apellidos.");
                if (!birthDate) throw new Error("La fecha de nacimiento es obligatoria.");

                // 1. Crear usuario en Auth
                const { data: authData, error: authError } = await supabase.auth.signUp({ 
                    email, 
                    password,
                    options: {
                        data: {
                            first_name: firstName,
                            last_name: lastName,
                            birth_date: birthDate
                        }
                    }
                });
                if (authError) throw authError;

                // 2. Actualizar perfil automáticamente con el nombre real
                if (authData.user) {
                    const fullName = `${firstName} ${lastName}`.trim();
                    // Intentamos actualizar el username con el nombre real
                    await supabase.from('profiles').update({ 
                        username: fullName,
                        // Nota: Si tienes columnas especificas en tu BD para fecha_nacimiento, agrégalas aquí.
                        // Por ahora guardamos lo básico para que la App funcione visualmente.
                        biography: `Se unió el ${new Date().toLocaleDateString()}`
                    }).eq('id', authData.user.id);
                }

                alert("¡Cuenta creada con éxito! Por favor inicia sesión.");
                setIsSignUp(false); // Volver al login para que entre
            } else {
                // Iniciar Sesión
                const { error } = await supabase.auth.signInWithPassword({ email, password });
                if (error) throw error;
            }
        } catch (error) {
            alert(error.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center p-4 relative overflow-hidden">
            {/* Fondo decorativo difuminado */}
            <div className="absolute top-[-20%] left-[-10%] w-[500px] h-[500px] bg-blue-900/20 rounded-full blur-[120px] pointer-events-none"></div>
            <div className="absolute bottom-[-20%] right-[-10%] w-[500px] h-[500px] bg-purple-900/20 rounded-full blur-[120px] pointer-events-none"></div>

            <div className="w-full max-w-5xl h-auto md:h-[650px] bg-[#121212] rounded-3xl shadow-2xl overflow-hidden border border-white/5 flex flex-col md:flex-row relative z-10">
                
  {/* --- SECCIÓN IZQUIERDA (BRANDING) --- */}
<div className="w-full md:w-1/2 bg-gradient-to-br from-[#0a1f3a] to-blue-900 p-10 flex flex-col justify-between relative overflow-hidden">
  <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?q=80&w=1000&auto=format&fit=crop')] bg-cover bg-center opacity-20 mix-blend-overlay"></div>

  <div className="relative z-10">
    <div className="flex items-center gap-3 text-white mb-6">
      <div className="bg-white/20 p-2 rounded-xl backdrop-blur-md">
        <img
          src="https://fuvxzmuyiosnnicrxqvg.supabase.co/storage/v1/object/public/covers/cover_28_1765746822197"
          alt="Soundly logo"
          className="w-8 h-8"
        />
      </div>

      <span className="text-4xl font-black tracking-tighter">
        Soundly
      </span>
    </div>

    <h2 className="text-4xl md:text-5xl font-bold text-white leading-tight mb-4">
      {isSignUp ? "Únete a la nueva era musical." : "Tu música, sin límites."}
    </h2>

    <p className="text-blue-100 text-lg opacity-90">
      {isSignUp
        ? "Crea, comparte y descubre playlists con una comunidad global de Soundly."
        : "Accede a musica sin anuncios y totalmente gratuita."}
    </p>
  </div>

  {/* Indicadores de características */}
  <div className="relative z-10 flex gap-4 mt-8 md:mt-0">
    <div className="bg-black/20 backdrop-blur-sm p-3 rounded-lg flex items-center gap-2 text-xs font-bold text-white border border-white/10">
      <Crown size={14} className="text-yellow-400" />
      Sin Anuncios (Pro)
    </div>

    <div className="bg-black/20 backdrop-blur-sm p-3 rounded-lg flex items-center gap-2 text-xs font-bold text-white border border-white/10">
      <Zap size={14} className="text-blue-400" />
      Alta Calidad
    </div>
  </div>
</div>


                {/* --- SECCIÓN DERECHA (FORMULARIO) --- */}
                <div className="w-full md:w-1/2 p-8 md:p-12 bg-[#121212] flex flex-col justify-center overflow-y-auto custom-scrollbar">
                    <h3 className="text-3xl font-bold text-white mb-2">
                        {isSignUp ? 'Crear cuenta' : 'Bienvenido de nuevo'}
                    </h3>
                    <p className="text-gray-400 mb-8 text-sm">
                        {isSignUp ? 'Completa tus datos para empezar.' : 'Introduce tus credenciales para acceder.'}
                    </p>

                    <form onSubmit={handleAuth} className="space-y-4">
                        {/* Campos exclusivos de Registro */}
                        {isSignUp && (
                            <div className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                        <label className="text-xs font-bold text-gray-400 ml-1">Nombre</label>
                                        <div className="relative">
                                            <User className="absolute left-3 top-3 text-gray-500" size={18} />
                                            <input required type="text" placeholder="Juan" value={firstName} onChange={e=>setFirstName(e.target.value)} className="w-full bg-[#1e1e1e] border border-white/10 rounded-xl py-3 pl-10 text-white outline-none focus:border-blue-500 focus:bg-[#252525] transition-all text-sm"/>
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-xs font-bold text-gray-400 ml-1">Apellidos</label>
                                        <div className="relative">
                                            <User className="absolute left-3 top-3 text-gray-500" size={18} />
                                            <input required type="text" placeholder="Pérez" value={lastName} onChange={e=>setLastName(e.target.value)} className="w-full bg-[#1e1e1e] border border-white/10 rounded-xl py-3 pl-10 text-white outline-none focus:border-blue-500 focus:bg-[#252525] transition-all text-sm"/>
                                        </div>
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <label className="text-xs font-bold text-gray-400 ml-1">Fecha de Nacimiento</label>
                                    <div className="relative">
                                        <CalendarCheck className="absolute left-3 top-3 text-gray-500" size={18} />
                                        <input required type="date" value={birthDate} onChange={e=>setBirthDate(e.target.value)} className="w-full bg-[#1e1e1e] border border-white/10 rounded-xl py-3 pl-10 text-white outline-none focus:border-blue-500 focus:bg-[#252525] transition-all text-sm appearance-none"/>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Campos Comunes */}
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-400 ml-1">Correo Electrónico</label>
                            <div className="relative">
                                <Mic2 className="absolute left-3 top-3 text-gray-500" size={18} /> {/* Usando icono genérico o Mail si está importado */}
                                <input required type="email" placeholder="hola@ejemplo.com" value={email} onChange={e=>setEmail(e.target.value)} className="w-full bg-[#1e1e1e] border border-white/10 rounded-xl py-3 pl-10 text-white outline-none focus:border-blue-500 focus:bg-[#252525] transition-all text-sm"/>
                            </div>
                        </div>

                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-400 ml-1">Contraseña</label>
                            <div className="relative">
                                <Lock className="absolute left-3 top-3 text-gray-500" size={18} />
                                <input required type="password" placeholder="••••••••" value={password} onChange={e=>setPassword(e.target.value)} className="w-full bg-[#1e1e1e] border border-white/10 rounded-xl py-3 pl-10 text-white outline-none focus:border-blue-500 focus:bg-[#252525] transition-all text-sm"/>
                            </div>
                        </div>

                        {/* Checkbox Términos (Solo Registro) */}
                        {isSignUp && (
                            <div className="flex items-start gap-3 py-2 animate-in fade-in">
                                <div className="relative flex items-center">
                                    <input 
                                        required 
                                        type="checkbox" 
                                        id="terms" 
                                        checked={termsAccepted} 
                                        onChange={(e) => setTermsAccepted(e.target.checked)}
                                        className="peer h-5 w-5 cursor-pointer appearance-none rounded-md border border-gray-500 bg-[#1e1e1e] transition-all checked:border-blue-500 checked:bg-blue-600"
                                    />
                                    <Check size={12} className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 peer-checked:opacity-100" />
                                </div>
                                <label htmlFor="terms" className="text-xs text-gray-400 cursor-pointer select-none">
                                    He leído y acepto los <span className="text-blue-400 hover:underline font-bold">Términos y Condiciones</span> y la Política de Privacidad de Soundly.
                                </label>
                            </div>
                        )}

                        <button 
                            disabled={loading} 
                            className="w-full bg-gradient-to-r from-[#0a1f3a] to-blue-700 hover:to-blue-600 text-white font-bold py-4 rounded-xl shadow-lg shadow-blue-900/20 transition-all active:scale-95 flex items-center justify-center gap-2 mt-4"
                        >
                            {loading ? <Loader className="animate-spin" size={20}/> : (isSignUp ? 'Crear Cuenta' : 'Iniciar Sesión')}
                        </button>
                    </form>

                    <div className="mt-6 text-center">
                        <p className="text-gray-500 text-sm">
                            {isSignUp ? '¿Ya tienes cuenta?' : '¿Aún no tienes cuenta?'}
                            <button 
                                onClick={() => { setIsSignUp(!isSignUp); setTermsAccepted(false); }} 
                                className="ml-2 text-white font-bold hover:text-blue-400 transition-colors underline decoration-blue-500/30 underline-offset-4"
                            >
                                {isSignUp ? 'Entrar ahora' : 'Regístrate gratis'}
                            </button>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};
const Toast = React.memo(({ message, onClose }) => {
    const [isVisible, setIsVisible] = useState(true);
    useEffect(() => { 
        const fadeTimer = setTimeout(() => setIsVisible(false), 2500);
        const closeTimer = setTimeout(onClose, 3000);
        return () => { clearTimeout(fadeTimer); clearTimeout(closeTimer); };
    }, [onClose]);
    return (
        <div className={`fixed bottom-24 left-1/2 transform -translate-x-1/2 bg-[#0a1f3a] text-white px-6 py-3 rounded-full shadow-2xl z-[60] flex items-center gap-2 font-bold border border-white/10 transition-opacity duration-500 ${isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
            <Check size={18}/> {message}
        </div>
    );
});

const AddToPlaylistMenu = React.memo(({ playlists, onSelect, onClose, isProUser }) => {
    const menuRef = useRef(null);
    useEffect(() => {
        const handleClickOutside = (event) => { if (menuRef.current && !menuRef.current.contains(event.target)) onClose(); };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [onClose]);

    const availablePlaylists = playlists.filter(p => p.name !== 'Favoritos');
    const displayPlaylists = isProUser ? availablePlaylists : availablePlaylists.slice(0, 5);

    return (
        <div ref={menuRef} className="absolute right-0 bottom-8 w-56 bg-[#282828] rounded-lg shadow-2xl py-2 z-50 border border-[#444]">
            <div className="px-4 py-2 text-[10px] text-gray-400 font-bold uppercase tracking-widest border-b border-[#444] mb-1">Añadir a playlist</div>
            <div className="max-h-48 overflow-y-auto custom-scrollbar">
                {displayPlaylists.map(p => (
                    <button key={p.id} onClick={() => { onSelect(p.id); onClose(); }} className="block w-full text-left px-4 py-3 text-sm text-white hover:bg-[#3e3e3e] truncate flex items-center gap-2">
                        <ListMusic size={14} className="text-gray-400"/> {p.name}
                    </button>
                ))}
                {displayPlaylists.length === 0 && <div className="px-4 py-2 text-sm text-gray-500 italic">No hay playlists disponibles</div>}
            </div>
        </div>
    );
});

// --- COMPONENTE PARA MOSTRAR LISTA DE USUARIOS (SEGUIDORES/SIGUIENDO) ---
const UsersListModal = React.memo(({ title, users, onClose, onUserClick }) => {
  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[100] p-4">
      <div className="bg-[#282828] rounded-xl w-full max-w-md max-h-[80vh] overflow-hidden">
        <div className="p-4 border-b border-[#444] flex justify-between items-center">
          <h3 className="text-xl font-bold text-white">{title}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-white">
            <X size={24}/>
          </button>
        </div>
        <div className="overflow-y-auto max-h-[60vh]">
          {users.length === 0 ? (
            <div className="p-8 text-center text-gray-400">No hay usuarios</div>
          ) : (
            users.map(user => (
              <div 
                key={user.id} 
                onClick={() => {
                  onUserClick && onUserClick(user);
                  onClose();
                }}
                className="flex items-center gap-3 p-3 hover:bg-[#3e3e3e] cursor-pointer"
              >
                <img 
                  src={user.avatar_url || `https://ui-avatars.com/api/?name=${user.username}`} 
                  className="w-10 h-10 rounded-full object-cover border border-white/10"
                />
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-white truncate">{user.username}</div>
                  {user.soundly_points !== undefined && (
                    <div className="text-xs text-gray-400 flex items-center gap-1">
                      <SoundlyCoin size={10}/> {user.soundly_points} puntos
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
});

const SongRow = React.memo(({ song, index, isCurrent, isPlaying, playSong, addToQueue, toggleFavorite, addToPlaylist, playlists, searchSongs, isProUser }) => {
    const { theme } = useTheme();
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const favPlaylist = playlists.find(p => p.name === 'Favoritos');
    const isFav = favPlaylist?.songs?.some(s => s.video_id === (song.videoId || song.video_id));
    const handlePlay = useCallback(() => playSong(song), [playSong, song]);
    const handleAddToQueue = useCallback((e) => { e.stopPropagation(); addToQueue(song); }, [addToQueue, song]);
    const handleToggleFavorite = useCallback((e) => { e.stopPropagation(); toggleFavorite(song); }, [toggleFavorite, song]);
    const handleToggleMenu = useCallback((e) => { e.stopPropagation(); setIsMenuOpen(prev => !prev); }, []);
    const handleSearchArtist = useCallback((e) => { e.stopPropagation(); searchSongs(e, song.channel); }, [searchSongs, song.channel]);
    const handleSelectPlaylist = useCallback((pid) => addToPlaylist(pid, song), [addToPlaylist, song]);
    const handleCloseMenu = useCallback(() => setIsMenuOpen(false), []);
    
    return (
      <div className={`hidden md:grid grid-cols-[40px_4fr_3fr_120px] items-center gap-4 p-2 rounded hover:bg-white/10 text-sm group cursor-pointer ${isCurrent ? 'bg-white/10' : ''} relative`} onClick={handlePlay}>
          <div className="flex justify-center items-center relative">
              <span className={`absolute text-gray-400 ${isCurrent ? 'opacity-0' : 'opacity-100 group-hover:opacity-0'}`}>{index + 1}</span>
              <div className={`p-1 rounded-full ${isCurrent || isPlaying ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                  {isCurrent && isPlaying ? <Disc className={`animate-spin text-[#0a1f3a]`} size={16}/> : <Play size={16} fill={isCurrent ? 'currentColor' : 'white'} className={isCurrent ? 'text-[#0a1f3a]' : 'text-white'}/>}
              </div>
          </div>
          <div className="flex items-center gap-3 overflow-hidden"><img src={song.img} className="w-10 h-10 rounded object-cover"/><span className={`truncate font-medium ${isCurrent ? 'text-[#0a1f3a]' : 'text-white'}`}>{song.title}</span></div>
          <button onClick={handleSearchArtist} className="text-gray-400 truncate hover:underline text-left">{song.channel}</button>
          <div className="flex justify-end gap-3 items-center opacity-0 group-hover:opacity-100">
              <button onClick={handleAddToQueue} title="Añadir a cola" className={`text-gray-400 hover:text-[#0a1f3a]`}><ListPlus size={18}/></button>
              <button onClick={handleToggleFavorite} className={`${isFav ? 'text-[#0a1f3a]' : `text-gray-400 hover:text-[#0a1f3a]`}`}><Heart size={18} fill={isFav ? "currentColor" : "none"}/></button>
              <div className="relative"><button onClick={handleToggleMenu} className="text-gray-400 hover:text-white pt-1"><Plus size={18}/></button>{isMenuOpen && <AddToPlaylistMenu playlists={playlists} onSelect={handleSelectPlaylist} onClose={handleCloseMenu} isProUser={isProUser}/>}</div>
          </div>
      </div>
    );
});
// Función robusta para leer líneas CSV respetando comillas y comas internas
const parseCSVLine = (str) => {
    const result = [];
    let current = '';
    let inQuotes = false;
    
    for (let i = 0; i < str.length; i++) {
        const char = str[i];
        if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
            result.push(current.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
            current = '';
        } else {
            current += char;
        }
    }
    result.push(current.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
    return result;
};
// --- NUEVO COMPONENTE: ITEM DE BÚSQUEDA CON MENÚ ---
const SearchResultItem = React.memo(({ song, playSong, addToQueue, toggleFavorite, addToPlaylist, playlists, isProUser }) => {
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    
    // Verificar si es favorita
    const favPlaylist = playlists.find(p => p.name === 'Favoritos');
    const isFav = favPlaylist?.songs?.some(s => s.video_id === (song.videoId || song.video_id));

    const handleMenuToggle = (e) => {
        e.stopPropagation();
        setIsMenuOpen(!isMenuOpen);
    };

    const handlePlaylistSelect = (pid) => {
        addToPlaylist(pid, song);
        setIsMenuOpen(false);
    };

    return (
        <div onClick={() => playSong(song)} className="flex items-center gap-3 p-2 bg-white/5 rounded-xl active:bg-white/10 group relative mb-2 cursor-pointer transition-colors hover:bg-white/10">
            <img src={song.img} className="w-14 h-14 rounded-lg object-cover shrink-0" />
            <div className="flex-1 min-w-0">
                <div className="font-bold truncate text-sm text-white">{song.title}</div>
                <div className="text-xs text-gray-400 truncate">{song.channel}</div>
            </div>
            
            <div className="flex items-center gap-1">
                {/* Botón Favoritos */}
                <button 
                    onClick={(e) => { e.stopPropagation(); toggleFavorite(song); }} 
                    className={`p-2 rounded-full transition-colors ${isFav ? 'text-[#0a1f3a]' : 'text-gray-400 hover:text-[#0a1f3a] hover:bg-white/10'}`}
                    title={isFav ? "Quitar de favoritos" : "Añadir a favoritos"}
                >
                    <Heart size={20} fill={isFav ? "currentColor" : "none"} />
                </button>

                {/* Botón Cola */}
                <button 
                    onClick={(e) => { e.stopPropagation(); addToQueue(song); }} 
                    className="p-2 text-gray-400 hover:text-white hover:bg-white/10 rounded-full transition-colors"
                    title="Añadir a la cola"
                >
                    <ListPlus size={20} />
                </button>

                {/* Botón Playlist (Menú) */}
                <div className="relative">
                    <button 
                        onClick={handleMenuToggle} 
                        className={`p-2 rounded-full transition-colors ${isMenuOpen ? 'text-white bg-white/10' : 'text-gray-400 hover:text-white hover:bg-white/10'}`}
                        title="Añadir a playlist"
                    >
                        <Plus size={20} />
                    </button>
                    
                    {isMenuOpen && (
                        <div className="absolute right-0 bottom-10 z-50">
                            <AddToPlaylistMenu 
                                playlists={playlists} 
                                onSelect={handlePlaylistSelect} 
                                onClose={() => setIsMenuOpen(false)} 
                                isProUser={isProUser} 
                            />
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
});
// --- VISTA TOP GLOBAL (Modificada a Azul Oscuro #0a1f3a) ---
const TopGlobalView = React.memo(({ supabase, session }) => {
    const { theme } = useTheme();
    const [activeTab, setActiveTab] = useState('points'); 
    const [leaderboard, setLeaderboard] = useState([]);
    const [groupLeaderboard, setGroupLeaderboard] = useState([]); // NUEVO
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchLeaderboard = async () => {
            setLoading(true);
            if (activeTab === 'groups') {
                 // LOGICA PARA GRUPOS
                 const { data } = await supabase.from('groups').select('*').order('total_group_points', { ascending: false }).limit(20);
                 if (data) setGroupLeaderboard(data);
            } else {
                 // LOGICA EXISTENTE PARA USUARIOS
                const orderBy = activeTab === 'points' ? 'soundly_points' : 'total_minutes';
                const { data, error } = await supabase
                    .from('profiles')
                    .select('username, avatar_url, soundly_points, total_minutes')
                    .eq('privacy_public_stats', true) 
                    .order(orderBy, { ascending: false })
                    .limit(50);
                if (!error) setLeaderboard(data);
            }
            setLoading(false);
        };
        fetchLeaderboard();
    }, [activeTab, supabase]);

    return (
        <div className="pb-10 max-w-5xl mx-auto px-4 md:px-0">
            <div className="mb-8 text-center">
                <h1 className="text-3xl md:text-4xl font-black text-white mb-2 flex justify-center items-center gap-3">
                    <Trophy className="text-[#0a1f3a]" size={40} /> Top Global
                </h1>
                <p className="text-gray-400">Los mejores usuarios y grupos de Soundly.</p>
            </div>

            <div className="flex flex-wrap justify-center gap-4 mb-8">
                <button onClick={() => setActiveTab('points')} className={`px-6 py-2 rounded-full font-bold flex items-center justify-center gap-2 transition ${activeTab === 'points' ? 'bg-[#0a1f3a] text-white' : 'bg-[#282828] text-gray-400 hover:text-white'}`}>
                    <SoundlyCoin size={18} /> Points
                </button>
                <button onClick={() => setActiveTab('minutes')} className={`px-6 py-2 rounded-full font-bold flex items-center justify-center gap-2 transition ${activeTab === 'minutes' ? 'bg-[#0a1f3a] text-white' : 'bg-[#282828] text-gray-400 hover:text-white'}`}>
                    <Clock size={18} /> Minutos
                </button>
                {/* NUEVO BOTON GRUPOS */}
                <button onClick={() => setActiveTab('groups')} className={`px-6 py-2 rounded-full font-bold flex items-center justify-center gap-2 transition ${activeTab === 'groups' ? 'bg-[#0a1f3a] text-white' : 'bg-[#282828] text-gray-400 hover:text-white'}`}>
                    <Users size={18} /> Grupos
                </button>
            </div>

            <div className="bg-[#181818] rounded-xl overflow-hidden border border-white/5">
                {/* Renderizado condicional según Tab */}
                {activeTab === 'groups' ? (
                    groupLeaderboard.map((g, i) => (
                        <div key={i} className="flex items-center justify-between p-4 border-b border-white/5">
                            <div className="flex items-center gap-4">
                                <span className="font-bold text-gray-500 w-6 text-center">{i+1}</span>
                                <img src={g.avatar_url || "https://via.placeholder.com/50"} className="w-10 h-10 rounded-lg"/>
                                <span className="font-bold">{g.name}</span>
                            </div>
                            <span className="text-[#0a1f3a] font-bold">{g.total_group_points} pts</span>
                        </div>
                    ))
                ) : (
                    // Renderizado original de usuarios
                    leaderboard.map((user, index) => (
                        <div key={index} className={`grid grid-cols-[60px_1fr_150px] p-4 items-center border-b border-white/5 hover:bg-white/5 transition`}>
                            <div className="flex justify-center"><span className="font-mono text-gray-500 font-bold">{index + 1}</span></div>
                            <div className="flex items-center gap-3">
                                <img src={user.avatar_url || `https://ui-avatars.com/api/?name=${user.username}`} className="w-10 h-10 rounded-full object-cover border border-white/10"/>
                                <span className={`font-bold text-white`}>{user.username}</span>
                            </div>
                            <div className="text-right font-mono font-bold text-white text-lg">
                                {activeTab === 'points' ? <span className="text-[#0a1f3a] flex items-center justify-end gap-1">{user.soundly_points} <SoundlyCoin size={14}/></span> : <span className="text-[#0a1f3a]">{user.total_minutes} min</span>}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
});

const PlaylistView = React.memo(({ selectedPlaylist, session, supabase, fetchData, playSong, togglePlay, currentSong, isPlaying, toggleShuffle, isShuffle, searchSongs, addToQueue, toggleFavorite, addToPlaylist, playlists, setSelectedPlaylist, isProUser, setView, setToast }) => {
    const { theme } = useTheme();
    const [isEditing, setIsEditing] = useState(false);
    const [editName, setEditName] = useState(selectedPlaylist.name);
    const [editDesc, setEditDesc] = useState(selectedPlaylist.description || '');
    const isCurrentPlaylistPlaying = isPlaying && selectedPlaylist.songs?.some(s => s.video_id === (currentSong?.videoId || currentSong?.video_id));

    useEffect(() => {
        setEditName(selectedPlaylist.name);
        setEditDesc(selectedPlaylist.description || '');
        setIsEditing(false);
    }, [selectedPlaylist.id]);

    const handleSave = useCallback(async () => {
        const updated = { ...selectedPlaylist, name: editName, description: editDesc };
        setSelectedPlaylist(updated);
        setIsEditing(false);
        const { error } = await supabase.from('playlists').update({ name: editName, description: editDesc }).eq('id', selectedPlaylist.id);
        if(!error) fetchData(session.user.id);
    }, [editName, editDesc, selectedPlaylist, setSelectedPlaylist, supabase, fetchData, session.user.id]);

    const handleCoverUpload = useCallback(async (e) => {
        const file = e.target.files[0]; if(!file) return;
        const path = `cover_${selectedPlaylist.id}_${Date.now()}`;
        const { error } = await supabase.storage.from('covers').upload(path, file);
        if(!error) {
            const { data } = supabase.storage.from('covers').getPublicUrl(path);
            await supabase.from('playlists').update({ cover_url: `${data.publicUrl}?t=${Date.now()}` }).eq('id', selectedPlaylist.id);
            fetchData(session.user.id);
        }
    }, [selectedPlaylist.id, supabase, fetchData, session.user.id]);

    const handleDeletePlaylist = useCallback(async () => {
        if (!window.confirm("¿Seguro que quieres eliminar esta playlist? Esta acción no se puede deshacer.")) return;
        await supabase.from('playlist_songs').delete().eq('playlist_id', selectedPlaylist.id);
        const { error } = await supabase.from('playlists').delete().eq('id', selectedPlaylist.id);
        if (!error) {
            setToast("Playlist eliminada");
            await fetchData(session.user.id); setView('home'); 
        } else { alert("Error al eliminar: " + error.message); }
    }, [selectedPlaylist.id, supabase, session.user.id, fetchData, setView, setToast]);

    const handleTogglePrivacy = useCallback(async () => {
        const newStatus = !selectedPlaylist.is_public;
        const updated = { ...selectedPlaylist, is_public: newStatus };
        setSelectedPlaylist(updated);
        const { error } = await supabase.from('playlists').update({ is_public: newStatus }).eq('id', selectedPlaylist.id);
        if (!error) { setToast(newStatus ? "Playlist ahora es Pública" : "Playlist ahora es Privada"); fetchData(session.user.id); } 
        else { setSelectedPlaylist(selectedPlaylist); alert("Error: " + error.message); }
    }, [selectedPlaylist, supabase, session.user.id, fetchData, setSelectedPlaylist, setToast]);

    const handleMainButton = useCallback(() => {
        if (isCurrentPlaylistPlaying) { togglePlay(); } 
        else if (selectedPlaylist.songs?.[0]) { playSong(selectedPlaylist.songs[0], selectedPlaylist.songs); }
    }, [isCurrentPlaylistPlaying, togglePlay, playSong, selectedPlaylist.songs]);

    const handleToggleEdit = useCallback(() => setIsEditing(prev => !prev), []);

    return (
        <div className="pb-10">
            <div className="flex flex-col md:flex-row items-end gap-6 mb-6 bg-[#181818] p-4 md:p-8 -mx-4 md:-mx-8 -mt-4 md:-mt-8"> 
                <div className="relative group w-40 h-40 md:w-52 md:h-52 shrink-0 shadow-2xl mx-auto md:mx-0">
                    <img src={selectedPlaylist.cover_url || "https://via.placeholder.com/300/333333/FFFFFF?text=Playlist"} className="w-full h-full object-cover"/>
                    <label className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 cursor-pointer text-white"><Edit3 size={32}/> <span className="text-xs mt-2 font-bold">Cambiar portada</span><input type="file" className="hidden" onChange={handleCoverUpload}/></label>
                </div>
                <div className="flex-1 overflow-hidden text-center md:text-left">
                    <div className="flex items-center justify-center md:justify-start gap-2 mb-2">
                        <p className="text-xs font-bold uppercase">{selectedPlaylist.is_public ? 'Playlist Pública' : 'Playlist Privada'}</p>
                        <button onClick={handleTogglePrivacy} title={selectedPlaylist.is_public ? "Hacer Privada" : "Hacer Pública"} className="text-gray-400 hover:text-white">
                            {selectedPlaylist.is_public ? <Globe size={14}/> : <Lock size={14}/>}
                        </button>
                    </div>

                    {isEditing ? (
                        <div className="space-y-2 mb-4 bg-[#181818] p-4 rounded border border-[#333]">
                            <input value={editName} onChange={e=>setEditName(e.target.value)} className="text-xl font-bold bg-[#333] text-white p-2 rounded w-full mb-2 outline-none"/>
                            <textarea value={editDesc} onChange={e=>setEditDesc(e.target.value)} className="text-sm bg-[#333] text-white p-2 rounded w-full outline-none" placeholder="Descripción..."/>
                            <div className="flex gap-2 justify-center md:justify-start">
                                <button onClick={handleSave} className={`bg-[#0a1f3a] text-white px-4 py-1 rounded font-bold hover:bg-blue-500`}><Check size={16}/> Guardar</button>
                                <button onClick={()=>setIsEditing(false)} className="text-white px-4 py-1 hover:bg-white/10 rounded"><X size={16}/> Cancelar</button>
                            </div>
                        </div>
                    ) : (
                        <>
                          <h1 onClick={handleToggleEdit} className="text-3xl md:text-6xl font-black mb-4 cursor-pointer hover:underline decoration-white/20 underline-offset-4 truncate">{selectedPlaylist.name}</h1>
                          <p className="text-gray-400 mb-4 text-sm truncate">{selectedPlaylist.description || "Sin descripción."}</p>
                        </>
                    )}
                    <div className="flex items-center justify-center md:justify-start gap-4">
                        <button onClick={handleMainButton} className={`bg-[#0a1f3a] rounded-full p-3.5 shadow-lg hover:bg-blue-500 transition-all`}>
                            {isCurrentPlaylistPlaying ? <Pause fill="white" className="text-white" size={28}/> : <Play fill="white" className="text-white" size={28}/>}
                        </button>
                        <button onClick={toggleShuffle} className={`p-2 rounded-full ${isShuffle ? 'text-[#0a1f3a]' : 'text-gray-400 hover:text-white'}`}><Shuffle size={24}/></button>
                        <button onClick={handleToggleEdit} className="text-gray-400 hover:text-white bg-[#282828] p-2 rounded-full hover:bg-[#333]"><MoreHorizontal size={24}/></button>
                        <button onClick={handleDeletePlaylist} className="text-red-500 hover:bg-red-500/10 p-2 rounded-full ml-2" title="Eliminar Playlist"><Trash2 size={20}/></button>
                    </div>
                </div>
            </div>
            <div className="space-y-1">
                <div className="hidden md:grid grid-cols-[40px_4fr_3fr_120px] text-gray-400 pb-2 mb-4 text-xs uppercase px-4 sticky top-0 bg-[#121212] z-10"><span>#</span><span>Título</span><span>Artista</span><span>Acciones</span></div>
                {selectedPlaylist.songs?.map((s, i) => (
                    <React.Fragment key={i}>
                        <div className="md:hidden mb-2">
                            <div onClick={() => playSong(s, selectedPlaylist.songs)} className="flex items-center gap-3 p-3 bg-[#181818] rounded-lg">
                                <img src={s.img} className="w-12 h-12 rounded object-cover"/>
                                <div className="flex-1 min-w-0">
                                    <div className={`font-bold truncate ${(currentSong?.videoId || currentSong?.video_id) === s.video_id ? 'text-[#0a1f3a]' : 'text-white'}`}>
                                        {s.title}
                                    </div>
                                    <div className="text-xs text-gray-400 truncate">{s.channel}</div>
                                </div>
                                <button onClick={(e) => {e.stopPropagation(); addToQueue(s);}} className={`text-gray-400 hover:text-[#0a1f3a]`}>
                                    <ListPlus size={20}/>
                                </button>
                            </div>
                        </div>
                        <SongRow 
                            song={{...s, videoId: s.video_id}} index={i} 
                            isCurrent={(currentSong?.videoId || currentSong?.video_id) === s.video_id}
                            isPlaying={isPlaying} 
                            playSong={(song)=>playSong(song, selectedPlaylist.songs)} 
                            addToQueue={addToQueue} toggleFavorite={toggleFavorite} addToPlaylist={addToPlaylist} playlists={playlists} searchSongs={searchSongs} isProUser={isProUser}
                        />
                    </React.Fragment>
                ))}
            </div>
        </div>
    );
});

const ProfileView = React.memo(({ userStats, playlists, history, topSongs, playSong, setSelectedPlaylist, setView, addToQueue, toggleFavorite, addToPlaylist, searchSongs, currentSong, isPlaying, fetchHistoryOnly, session, supabase, isProUser }) => {
    const { theme } = useTheme();
    const publicPlaylists = playlists.filter(p => p.is_public !== false);

    // --- ESTADOS PARA SEGUIDORES/SIGUIENDO ---
    const [followersCount, setFollowersCount] = useState(0);
    const [followingCount, setFollowingCount] = useState(0);
    const [showFollowers, setShowFollowers] = useState(false);
    const [showFollowing, setShowFollowing] = useState(false);
    const [followersList, setFollowersList] = useState([]);
    const [followingList, setFollowingList] = useState([]);
    
    const [stats, setStats] = useState({ dailyAverage: 0, monthlyMinutes: 0, yearlyMinutes: 0, daysRegistered: 1 });

    useEffect(() => {
        const calculateStats = async () => {
            if (!userStats || !session || !supabase) return;

            const now = new Date();
            const registerDate = userStats.created_at ? new Date(userStats.created_at) : now;
            const diffTime = Math.abs(now - registerDate);
            const daysRegistered = Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
            const totalMinutes = userStats.total_minutes || 0;
            const dailyAverage = totalMinutes > 0 ? (totalMinutes / daysRegistered).toFixed(1) : 0;
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
            const startOfYear = new Date(now.getFullYear(), 0, 1).toISOString();
            const AVG_SONG_DURATION = 3.5;

            try {
                // Historial
                const { count: monthCount } = await supabase.from('listening_history').select('*', { count: 'exact', head: true }).eq('user_id', session.user.id).gte('played_at', startOfMonth);
                const { count: yearCount } = await supabase.from('listening_history').select('*', { count: 'exact', head: true }).eq('user_id', session.user.id).gte('played_at', startOfYear);
                
                setStats({ daysRegistered, dailyAverage, monthlyMinutes: Math.floor((monthCount || 0) * AVG_SONG_DURATION), yearlyMinutes: Math.floor((yearCount || 0) * AVG_SONG_DURATION) });

                // Social
                const { count: followers } = await supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', session.user.id);
                setFollowersCount(followers || 0);

                const { count: following } = await supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', session.user.id);
                setFollowingCount(following || 0);

            } catch (error) { console.error(error); }
        };
        calculateStats();
    }, [userStats, session, supabase]);

    const fetchFollowersList = async () => {
        const { data } = await supabase
          .from('follows')
          .select('follower_id, profiles!follows_follower_id_fkey(*)')
          .eq('following_id', session.user.id);
        
        if (data) {
          setFollowersList(data.map(item => item.profiles));
          setShowFollowers(true);
        }
    };

    const fetchFollowingList = async () => {
        const { data } = await supabase
          .from('follows')
          .select('following_id, profiles!follows_following_id_fkey(*)')
          .eq('follower_id', session.user.id);
        
        if (data) {
          setFollowingList(data.map(item => item.profiles));
          setShowFollowing(true);
        }
    };

    const handlePlaylistClick = useCallback((p) => { setSelectedPlaylist(p); setView('playlist-view'); }, [setSelectedPlaylist, setView]);

    return (
      <div className="pb-10 relative">
          {/* --- BANNER DE DISEÑO PREMIUM --- */}
          <div className="relative w-full bg-[#121212] -mt-4 md:-mt-8 -mx-4 md:-mx-8 mb-8">
              
              {/* Fondo con degradado sofisticado */}
              <div className="absolute inset-0 bg-gradient-to-b from-blue-900/60 via-[#121212] to-[#121212] opacity-80 z-0"></div>
              
              {/* Contenido del Banner */}
              <div className="relative z-10 p-6 md:p-10 pt-20 flex flex-col md:flex-row items-center md:items-end gap-8 min-h-[340px]">
                  
                  {/* Avatar con sombra suave */}
                  <div className="relative group shrink-0">
                      <div className="absolute inset-0 bg-black/20 rounded-full blur-xl transform translate-y-4"></div>
                      <img 
                        src={userStats.avatar_url || `https://ui-avatars.com/api/?name=${userStats.username}&size=256`} 
                        className="relative w-40 h-40 md:w-56 md:h-56 rounded-full object-cover shadow-2xl border-4 border-white/5 group-hover:scale-[1.02] transition-transform duration-500"
                      />
                      {isProUser && (
                        <div className="absolute bottom-2 right-2 bg-blue-500 text-white p-2 rounded-full border-4 border-[#121212] shadow-lg" title="Usuario PRO">
                            <Check size={20} strokeWidth={4}/>
                        </div>
                      )}
                  </div>

                  {/* Información de texto */}
                  <div className="flex flex-col gap-2 w-full overflow-hidden text-center md:text-left pb-2">
                      <span className="text-xs font-bold uppercase tracking-[0.2em] text-blue-200/80">Perfil</span>
                      
                      <h1 className="text-4xl md:text-7xl font-black text-white tracking-tighter mb-2 drop-shadow-lg truncate">
                        {userStats.username || 'Usuario'}
                      </h1>
                      
                      {userStats.biography && (
                        <p className="text-gray-300/90 text-sm md:text-lg max-w-2xl font-medium mb-4 line-clamp-2">
                            {userStats.biography}
                        </p>
                      )}
                      
                      {/* Botones de estadísticas estilo "Glass" */}
                      <div className="flex flex-wrap justify-center md:justify-start items-center gap-3 mt-2">
                          
                          <button 
                             onClick={fetchFollowersList} 
                             className="group flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/5 transition-all active:scale-95"
                          >
                              <span className="font-black text-white text-lg">{followersCount}</span> 
                              <span className="text-sm text-gray-400 group-hover:text-white transition-colors">Seguidores</span>
                          </button>

                          <button 
                             onClick={fetchFollowingList} 
                             className="group flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/5 transition-all active:scale-95"
                          >
                              <span className="font-black text-white text-lg">{followingCount}</span> 
                              <span className="text-sm text-gray-400 group-hover:text-white transition-colors">Siguiendo</span>
                          </button>

                          <div className="hidden md:block w-px h-8 bg-white/10 mx-2"></div>

                          <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#0a1f3a]/40 border border-[#0a1f3a] text-[#4FA3F7]">
                              <SoundlyCoin size={18}/> 
                              <span className="font-bold">{userStats.soundly_points || 0}</span> 
                              <span className="text-xs uppercase tracking-wide opacity-80">Puntos</span>
                          </div>
                      </div>
                  </div>
              </div>
          </div>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-8 px-4">
              <div className="lg:col-span-2 space-y-10">
                  <section>
                      <h2 className="text-2xl font-bold mb-4 text-white">Top canciones del mes</h2>
                      {topSongs && topSongs.length > 0 ? (
                          <div className="space-y-1">
                              {topSongs.map((song, i) => (
                                  <div key={i} className="md:hidden mb-2">
                                      <div onClick={() => playSong(song)} className="flex items-center gap-3 p-3 bg-[#181818] rounded-lg">
                                          <img src={song.img} className="w-12 h-12 rounded object-cover"/>
                                          <div className="flex-1 min-w-0">
                                              <div className={`font-bold truncate ${(currentSong?.videoId || currentSong?.video_id) === (song.videoId || song.video_id) ? 'text-[#0a1f3a]' : 'text-white'}`}>
                                                  {song.title}
                                              </div>
                                              <div className="text-xs text-gray-400 truncate">{song.channel}</div>
                                          </div>
                                          <button onClick={(e) => {e.stopPropagation(); addToQueue(song);}} className={`text-gray-400 hover:text-[#0a1f3a]`}>
                                              <ListPlus size={20}/>
                                          </button>
                                      </div>
                                  </div>
                              ))}
                              <div className="hidden md:block">
                                  {topSongs.map((song, i) => (<SongRow key={i} song={song} index={i} isCurrent={(currentSong?.videoId || currentSong?.video_id) === (song.videoId || song.video_id)} isPlaying={isPlaying} playSong={playSong} addToQueue={addToQueue} toggleFavorite={toggleFavorite} addToPlaylist={addToPlaylist} playlists={playlists} searchSongs={searchSongs} isProUser={isProUser}/>))}
                              </div>
                          </div>
                      ) : (<div className="text-gray-400 p-4 border border-dashed border-gray-700 rounded-lg text-center">Aún no tienes canciones top este mes.</div>)}
                  </section>
                  <section>
                    <h2 className="text-2xl font-bold mb-4 text-white">Playlists Públicas</h2>
                    {publicPlaylists.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                            {publicPlaylists.map(p => (
                                <div key={p.id} onClick={() => handlePlaylistClick(p)} className="bg-[#181818] p-4 rounded-lg hover:bg-[#282828] cursor-pointer group shadow-md transition-all duration-300 hover:scale-[1.02]">
                                    <div className="relative aspect-square mb-4">
                                        {p.cover_url ? (<img src={p.cover_url} className="w-full h-full object-cover rounded-md shadow-lg"/>) : (<div className="w-full h-full bg-[#333] rounded-md flex items-center justify-center shadow-lg"><ListMusic size={48} className="text-gray-600"/></div>)}
                                        <div className={`absolute bottom-2 right-2 bg-[#0a1f3a] rounded-full p-3 shadow-xl opacity-0 group-hover:opacity-100 translate-y-2 group-hover:translate-y-0 transition-all`}><Play fill="white" className="text-white" size={20}/></div>
                                    </div>
                                    <h3 className="font-bold truncate text-white text-md">{p.name}</h3>
                                    <p className="text-sm text-gray-400 truncate">De {userStats.username}</p>
                                </div>
                            ))}
                        </div>
                    ) : (<p className="text-gray-500 italic">No tienes playlists públicas.</p>)}
                  </section>
              </div>
              <div className="space-y-8">
                <section>
                    <h2 className="text-xl font-bold mb-4 text-white">Escuchado recientemente</h2>
                    <div className="bg-[#181818] rounded-xl p-2">
                        {history.length > 0 ? history.slice(0, 6).map((item, i)=>(
                        <div key={i} onClick={()=>playSong(item)} className="flex items-center gap-3 p-2 rounded-md hover:bg-white/10 cursor-pointer transition">
                            <img src={item.img} className="w-12 h-12 rounded object-cover shadow-sm"/>
                            <div className="overflow-hidden"><p className="font-bold truncate text-sm text-white hover:underline">{item.title}</p><p className="text-xs text-gray-400 truncate">{item.channel}</p></div>
                        </div>
                        )) : <p className="text-gray-500 p-4 text-center text-sm">Tu historial aparecerá aquí.</p>}
                    </div>
                </section>
                <div className="bg-[#181818] p-6 rounded-xl border border-white/5">
                    <h3 className="font-bold text-white mb-2 flex items-center gap-2"><TrendingUp size={18} className="text-[#0a1f3a]"/> Estadísticas</h3>
                    <div className="space-y-3">
                        <div className="flex justify-between items-center text-sm">
                            <span className="text-gray-400">Tiempo total</span>
                            <span className="text-white font-bold">{Math.floor(userStats.total_minutes || 0)} min</span>
                        </div>
                        <div className="w-full bg-gray-700 h-1 rounded-full overflow-hidden">
                             <div className="bg-[#0a1f3a] h-full" style={{width: '60%'}}></div>
                        </div>
                        <p className="text-xs text-gray-500 mt-2">
                           Miembro desde hace <span className="text-white">{stats.daysRegistered} días</span>.
                        </p>
                    </div>
                </div>
              </div>
          </div>

        {/* --- MODALES --- */}
        {showFollowers && (
            <UsersListModal
            title="Mis Seguidores"
            users={followersList}
            onClose={() => setShowFollowers(false)}
            onUserClick={(user) => {
                setCommunitySelectedUser(user);
                setView('community-profile');
            }}
            />
        )}

        {showFollowing && (
            <UsersListModal
            title="Personas que sigo"
            users={followingList}
            onClose={() => setShowFollowing(false)}
            onUserClick={(user) => {
                setCommunitySelectedUser(user);
                setView('community-profile');
            }}
            />
        )}
      </div>
    );
});

const SettingsCard = React.memo(({ title, icon, children }) => (
    <div className="bg-[#1a1a1a] p-6 rounded-lg mb-4">
        <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-white">{icon} {title}</h3>
        <div className="space-y-4">{children}</div>
    </div>
));

const SettingItem = React.memo(({ label, children }) => (
    <div className="flex flex-col md:flex-row md:justify-between md:items-center py-2 gap-2 md:gap-0">
        <span className="text-gray-300">{label}</span>
        {children}
    </div>
));

const SettingsView = React.memo(({ userStats, session, supabase, fetchData, setToast, isQueuePersistent, setIsQueuePersistent }) => {
    const { theme } = useTheme();
    const [newName, setNewName] = useState(userStats.username || '');
    const [newBio, setNewBio] = useState(userStats.biography || '');
    const [uploading, setUploading] = useState(false);
    const [audioQuality, setAudioQuality] = useState('High');
    const [isAutoplayEnabled, setIsAutoplayEnabled] = useState(true);
    const [isPublicStats, setIsPublicStats] = useState(userStats.privacy_public_stats ?? true);
    
    const handleSave = useCallback(async () => {
        const now = new Date();
        const lastChange = userStats.last_username_change ? new Date(userStats.last_username_change) : null;
        const updates = { biography: newBio };
        if (newName !== userStats.username) {
            if (lastChange && (now - lastChange < THIRTY_DAYS_MS)) { alert("Solo puedes cambiar nombre cada 30 días."); return; }
            updates.username = newName; updates.last_username_change = now.toISOString();
        }
        const { error } = await supabase.from('profiles').update(updates).eq('id', session.user.id);
        if (!error) { setToast("Perfil actualizado"); fetchData(session.user.id); }
    }, [newName, newBio, userStats, session, supabase, setToast, fetchData]);

    const handleUpload = useCallback(async (e) => {
        const file = e.target.files[0]; if (!file) return; setUploading(true);
        const fileName = `${session.user.id}_${Date.now()}`; 
        const { error } = await supabase.storage.from('avatars').upload(fileName, file);
        if (!error) {
            const { data } = supabase.storage.from('avatars').getPublicUrl(fileName);
            const finalUrl = `${data.publicUrl}?t=${Date.now()}`;
            await supabase.from('profiles').update({ avatar_url: finalUrl }).eq('id', session.user.id);
            fetchData(session.user.id);
            setToast("Foto actualizada");
        } else { alert(error.message); }
        setUploading(false);
    }, [session, supabase, fetchData, setToast]);

    const toggleQueuePersistence = useCallback(() => setIsQueuePersistent(prev => !prev), [setIsQueuePersistent]);
    
    const togglePublicStats = async () => {
        const newState = !isPublicStats;
        setIsPublicStats(newState);
        const { error } = await supabase.from('profiles').update({ privacy_public_stats: newState }).eq('id', session.user.id);
        if(!error) { 
            setToast(newState ? "Perfil visible en Top Global" : "Perfil oculto en Top Global");
            fetchData(session.user.id);
        }
    };

    return (
        <div className="max-w-4xl mx-auto mt-8 space-y-8 pb-10 px-4 md:px-0">
            <h1 className="text-3xl md:text-4xl font-bold mb-8">Configuración</h1>
            
            <section className="bg-[#181818] p-4 md:p-8 rounded-xl">
                <h2 className="text-2xl font-bold mb-6 flex items-center gap-2 pb-4"><User/> Perfil Público</h2>
                <div className="flex flex-col md:flex-row items-start gap-8 mb-8">
                    <div className="flex flex-col items-center gap-3">
                        <img src={userStats.avatar_url || `https://ui-avatars.com/api/?name=${session.user.email}`} className="w-32 h-32 rounded-full object-cover border-4 border-[#333]"/>
                        <label className="bg-white text-black px-4 py-2 rounded-full text-sm font-bold cursor-pointer flex items-center gap-2">
                            {uploading ? <Loader className="animate-spin" size={16}/> : <Camera size={16}/>} Cambiar Foto
                            <input type="file" className="hidden" onChange={handleUpload} accept="image/*"/>
                        </label>
                    </div>
                    <div className="flex-1 space-y-4">
                        <div><label className="block text-gray-400 text-sm font-bold mb-1">Nombre de Usuario</label><input value={newName} onChange={e=>setNewName(e.target.value)} className="w-full bg-[#2a2a2a] p-3 rounded text-white outline-none focus:ring-2 focus:ring-blue-500/50"/></div>
                        <div><label className="block text-gray-400 text-sm font-bold mb-1">Biografía</label><textarea value={newBio} onChange={e=>setNewBio(e.target.value)} className="w-full bg-[#2a2a2a] p-3 rounded text-white h-24 outline-none focus:ring-2 focus:ring-blue-500/50" placeholder="Descripción..."/></div>
                        <button onClick={handleSave} className={`bg-[#0a1f3a] text-white font-bold px-6 py-2 rounded-full hover:bg-blue-500 w-full md:w-auto md:float-right transition`}>Guardar Cambios</button>
                    </div>
                </div>
            </section>
            
            <section className="bg-[#181818] p-4 md:p-8 rounded-xl">
                <h2 className="text-2xl font-bold mb-6 flex items-center gap-2"><Settings/> Privacidad y Preferencias</h2>
                <SettingsCard title="Social y Rankings" icon={<Globe size={20}/>}>
                    <SettingItem label="Aparecer en Top Global">
                         <div className="flex items-center gap-3">
                            <span className="text-xs text-gray-500">{isPublicStats ? 'Visible' : 'Oculto'}</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input type="checkbox" checked={isPublicStats} onChange={togglePublicStats} className="sr-only peer" />
                                <div className={`w-11 h-6 bg-gray-600 rounded-full peer peer-checked:bg-[#0a1f3a] peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 transition-all`}></div>
                            </label>
                         </div>
                    </SettingItem>
                </SettingsCard>

                <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-white mt-8"><Volume2 size={20}/> Reproducción</h3>
                <div className="bg-[#1a1a1a] p-6 rounded-lg mb-4 space-y-4">
                    <SettingItem label="Calidad de Audio">
                        <select value={audioQuality} onChange={e => setAudioQuality(e.target.value)} className="bg-[#333] p-1.5 rounded text-sm text-white outline-none w-full md:w-auto">
                            <option value="Low">Baja (96 kbps)</option>
                            <option value="Standard">Estándar (160 kbps)</option>
                            <option value="High">Alta (320 kbps)</option>
                        </select>
                    </SettingItem>
                    <SettingItem label="Reproducción automática">
                        <label className="relative inline-flex items-center cursor-pointer">
                            <input type="checkbox" checked={isAutoplayEnabled} onChange={() => setIsAutoplayEnabled(!isAutoplayEnabled)} className="sr-only peer" />
                            <div className={`w-11 h-6 bg-gray-600 rounded-full peer peer-checked:bg-[#0a1f3a] peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 transition-all`}></div>
                        </label>
                    </SettingItem>
                </div>

                <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-white mt-8"><Clock size={20}/> Datos</h3>
                <div className="bg-[#1a1a1a] p-6 rounded-lg mb-4 space-y-4">
                    <SettingItem label="Mantener cola al salir">
                        <label className="relative inline-flex items-center cursor-pointer">
                            <input type="checkbox" checked={isQueuePersistent} onChange={toggleQueuePersistence} className="sr-only peer" />
                            <div className={`w-11 h-6 bg-gray-600 rounded-full peer peer-checked:bg-[#0a1f3a] peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 transition-all`}></div>
                        </label>
                    </SettingItem>
                    <SettingItem label="Borrar historial">
                        <button onClick={() => setToast("Historial borrado")} className="bg-red-600 hover:bg-red-500 text-white text-sm font-bold py-1 px-3 rounded">Borrar</button>
                    </SettingItem>
                </div>
            </section>
        </div>
    );
});
const LibraryView = React.memo(({ playlists, setSelectedPlaylist, setView, isProUser, session, supabase, fetchData, setToast }) => {
    // Estados para el Modal y la Importación
    const [showImportModal, setShowImportModal] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [importProgress, setImportProgress] = useState(0);
    const [importLog, setImportLog] = useState('');
    const [tutorialTab, setTutorialTab] = useState('exportify');

    const userPlaylists = playlists.filter(p => p.name !== 'Favoritos');
    const favPlaylist = playlists.find(p => p.name === 'Favoritos') || { name: 'Favoritos', songs: [] };

    const handlePlaylistClick = useCallback((p, isLocked) => {
        if (isLocked) return;
        setSelectedPlaylist(p);
        setView('playlist-view');
    }, [setSelectedPlaylist, setView]);

    return (
        <div className="pb-10 relative">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
                <h1 className="text-3xl font-bold flex items-center gap-3 text-white">
                    <Library size={32} /> Tu Biblioteca
                </h1>
                
                <button 
                    onClick={() => setShowImportModal(true)}
                    className="bg-[#0a1f3a] hover:bg-blue-600 border border-white/10 text-white px-5 py-2.5 rounded-xl flex items-center gap-2 font-bold text-sm transition-all active:scale-95 shadow-lg shadow-blue-900/20"
                >
                    <Upload size={18} /> Importar Playlist
                </button>
            </div>

            {/* GRID DE PLAYLISTS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-6">
                {/* Favoritos */}
                <div onClick={() => handlePlaylistClick(favPlaylist, false)} className="col-span-1 sm:col-span-2 bg-gradient-to-br from-indigo-700 to-purple-900 p-8 rounded-xl cursor-pointer hover:bg-opacity-90 active:bg-opacity-80 relative group shadow-xl overflow-hidden transition-all hover:scale-[1.02]">
                    <div className="absolute top-0 right-0 p-8 opacity-10"><Heart size={100} fill="white"/></div>
                    <div className="absolute bottom-6 left-6 relative z-10">
                        <h2 className="text-3xl font-black text-white mb-1 tracking-tight">Favoritos</h2>
                        <p className="text-indigo-200 text-sm font-bold bg-black/20 px-2 py-1 rounded w-fit">{favPlaylist.songs?.length || 0} canciones</p>
                    </div>
                    <div className={`absolute bottom-6 right-6 bg-[#0a1f3a] rounded-full p-4 shadow-xl opacity-0 group-hover:opacity-100 transition-all z-10`}><Play fill="white" className="text-white" size={28} /></div>
                </div>

                {/* Resto de Playlists */}
                {userPlaylists.map((p, index) => {
                    const isLocked = !isProUser && index >= 5;
                    return (
                        <div key={p.id} onClick={() => handlePlaylistClick(p, isLocked)} className={`bg-[#181818] p-4 rounded-xl cursor-pointer group shadow-md relative border border-white/5 transition-all ${isLocked ? 'opacity-50 cursor-not-allowed' : 'hover:bg-[#202020] hover:-translate-y-1'}`}>
                            <div className="relative aspect-square mb-4 overflow-hidden rounded-lg">
                                {p.cover_url ? (
                                    <img src={p.cover_url} className="w-full h-full object-cover shadow-lg transition-transform group-hover:scale-105" />
                                ) : (
                                    <div className="w-full h-full bg-[#2a2a2a] flex items-center justify-center shadow-lg">
                                        <ListMusic size={40} className="text-gray-600" />
                                    </div>
                                )}
                                {!isLocked && <div className={`absolute bottom-2 right-2 bg-[#0a1f3a] rounded-full p-3 shadow-xl opacity-0 group-hover:opacity-100 translate-y-2 group-hover:translate-y-0 transition-all`}><Play fill="white" className="text-white" size={20} /></div>}
                                {isLocked && <div className="absolute inset-0 bg-black/70 flex items-center justify-center backdrop-blur-[2px]"><Lock size={40} className="text-gray-400" /></div>}
                            </div>
                            <h3 className="font-bold truncate text-white text-md mb-1">{p.name}</h3>
                            <div className="flex items-center gap-2">
                                <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${p.is_public ? 'bg-blue-900/30 text-blue-400' : 'bg-gray-700 text-gray-400'}`}>
                                    {p.is_public ? 'Pública' : 'Privada'}
                                </span>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* --- MODAL DE IMPORTACIÓN --- */}
            {showImportModal && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-[#181818] w-full max-w-2xl rounded-2xl shadow-2xl border border-white/10 overflow-hidden flex flex-col max-h-[90vh]">
                        
                        <div className="bg-[#0a1f3a] p-6 flex justify-between items-center border-b border-white/5">
                            <div>
                                <h2 className="text-2xl font-black text-white flex items-center gap-2">
                                    <Upload size={24}/> Importar Playlist
                                </h2>
                                <p className="text-blue-200/70 text-sm mt-1">Sube tu archivo CSV (Sin usar cuota YouTube).</p>
                            </div>
                            <button onClick={() => !isImporting && setShowImportModal(false)} className="bg-white/10 hover:bg-white/20 p-2 rounded-full text-white transition">
                                <X size={20}/>
                            </button>
                        </div>

                        <div className="p-6 overflow-y-auto custom-scrollbar">
                            <div className={`border-2 border-dashed ${isImporting ? 'border-blue-500 bg-blue-900/10' : 'border-gray-600 hover:border-blue-400 hover:bg-[#222]'} rounded-xl p-8 text-center transition-all mb-8 group`}>
                                {isImporting ? (
                                    <div className="flex flex-col items-center py-2">
                                        <Loader className="animate-spin text-blue-400 mb-4" size={40}/>
                                        <h3 className="text-xl font-bold text-white mb-1">{importProgress}% Completado</h3>
                                        <p className="text-blue-300 text-sm animate-pulse mb-4">{importLog}</p>
                                        <div className="w-full bg-gray-700 h-2 rounded-full overflow-hidden max-w-sm">
                                            <div className="bg-blue-500 h-full transition-all duration-300" style={{width: `${importProgress}%`}}></div>
                                        </div>
                                        <p className="text-yellow-500/80 text-xs mt-4 font-semibold">⚠️ No cierres esta ventana.</p>
                                    </div>
                                ) : (
                                    <label className="cursor-pointer flex flex-col items-center py-4 w-full h-full">
                                        <div className="bg-[#2a2a2a] group-hover:bg-[#0a1f3a] group-hover:text-white p-4 rounded-full mb-4 shadow-lg transition-colors text-gray-400">
                                            <Upload size={32} />
                                        </div>
                                        <span className="text-lg font-bold text-white mb-1">Selecciona archivo .CSV</span>
                                        <span className="text-sm text-gray-400">Exportado de Spotify o TuneMyMusic</span>
                                        <input type="file" accept=".csv,.txt" className="hidden" onChange={handleImportCSV} />
                                    </label>
                                )}
                            </div>

                            {!isImporting && (
                                <div className="bg-[#222] rounded-xl overflow-hidden border border-white/5">
                                    <div className="flex border-b border-white/5">
                                        <button onClick={() => setTutorialTab('exportify')} className={`flex-1 py-3 text-sm font-bold transition-colors ${tutorialTab === 'exportify' ? 'text-green-400 bg-green-900/20 border-b-2 border-green-400' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>Opción A: Exportify</button>
                                        <button onClick={() => setTutorialTab('tunemymusic')} className={`flex-1 py-3 text-sm font-bold transition-colors ${tutorialTab === 'tunemymusic' ? 'text-purple-400 bg-purple-900/20 border-b-2 border-purple-400' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>Opción B: Tune My Music</button>
                                    </div>
                                    <div className="p-6">
                                        {tutorialTab === 'exportify' ? (
                                            <div className="text-sm text-gray-400">Ve a <a href="https://exportify.net" target="_blank" className="text-green-400 underline">exportify.net</a>, loguéate y descarga el CSV de tu playlist.</div>
                                        ) : (
                                            <div className="text-sm text-gray-400">Ve a <a href="https://tunemymusic.com" target="_blank" className="text-purple-400 underline">TuneMyMusic</a>, selecciona origen Spotify y destino Fichero (CSV).</div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
});
// --- COMPONENTE VISUALIZADOR DE LETRAS (Lyrics.ovh) ---
const LyricsOverlay = React.memo(({ song, onClose, plainLyrics, syncedLyrics, loading, error, currentTime, onSeek }) => {
    const [parsedLyrics, setParsedLyrics] = useState([]);
    const activeLineRef = useRef(null);
    const containerRef = useRef(null);

    // Parseamos la letra cuando llega
    useEffect(() => {
        if (syncedLyrics) {
            setParsedLyrics(parseSyncedLyrics(syncedLyrics));
        } else {
            setParsedLyrics([]);
        }
    }, [syncedLyrics]);

    // Encontramos el índice activo
    const activeIndex = useMemo(() => {
        if (!parsedLyrics.length) return -1;
        return parsedLyrics.findLastIndex(line => currentTime >= line.time);
    }, [currentTime, parsedLyrics]);

    // Efecto de Auto-Scroll Suave
    useEffect(() => {
        if (activeLineRef.current) {
            activeLineRef.current.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
            });
        }
    }, [activeIndex]);

    return (
        <div className="fixed inset-0 z-[100] flex flex-col animate-in fade-in duration-500 bg-[#0a1f3a]">
            
            {/* --- FONDO DINÁMICO (BLUR) --- */}
            <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
                <img 
                    src={song.img} 
                    className="w-full h-full object-cover blur-3xl opacity-40 scale-125 brightness-50 transition-all duration-1000" 
                    alt="Background"
                />
                <div className="absolute inset-0 bg-black/20" />
            </div>

            {/* --- HEADER --- */}
            <div className="relative z-20 flex justify-between items-center p-6 md:p-8">
                <div className="flex items-center gap-4">
                    <img src={song.img} className="w-12 h-12 md:w-16 md:h-16 rounded-lg shadow-2xl object-cover border border-white/10" />
                    <div className="flex flex-col">
                        <h2 className="text-lg md:text-2xl font-black text-white truncate max-w-[200px] md:max-w-md leading-tight">{song.title}</h2>
                        <p className="text-white/60 font-bold text-xs md:text-sm">{song.channel}</p>
                    </div>
                </div>
                <button 
                    onClick={onClose} 
                    className="bg-white/10 hover:bg-white/20 p-3 rounded-full text-white transition-all transform hover:rotate-90 active:scale-90 backdrop-blur-md"
                >
                    <X size={24} />
                </button>
            </div>

            {/* --- CONTENEDOR DE LETRAS --- */}
            <div className="relative z-10 flex-1 overflow-y-auto custom-scrollbar px-6 md:px-0 scroll-smooth" ref={containerRef}>
                <div className="max-w-4xl mx-auto py-[40vh] flex flex-col gap-6 md:gap-9 text-left md:text-center transition-all">
                    
                    {loading ? (
                        <div className="flex flex-col items-center justify-center opacity-70 h-full">
                            <Loader className="animate-spin text-white mb-4" size={48} />
                            <p className="text-xl font-bold text-white animate-pulse">Buscando letra...</p>
                        </div>
                    ) : error ? (
                        <div className="flex flex-col items-center gap-6 text-center mt-10">
                            <div className="bg-white/10 p-8 rounded-full backdrop-blur-md"><Mic2 size={64} className="text-white/50" /></div>
                            <h3 className="text-3xl font-black text-white">Letra no disponible</h3>
                            <p className="text-white/60 text-lg max-w-md">{error}</p>
                        </div>
                    ) : parsedLyrics.length > 0 ? (
                        // MODO SINCRONIZADO PRO
                        parsedLyrics.map((line, i) => {
                            const isActive = i === activeIndex;
                            const isPast = i < activeIndex;
                            
                            return (
                                <p 
                                    key={i}
                                    ref={isActive ? activeLineRef : null}
                                    onClick={() => onSeek && onSeek(line.time)}
                                    className={`
                                        cursor-pointer transition-all duration-500 ease-out font-black leading-snug select-none tracking-tight
                                        ${isActive ? 'text-white scale-100 origin-left md:origin-center opacity-100 text-3xl md:text-5xl py-4' : 'text-white/30 scale-95 opacity-50 hover:opacity-80 hover:text-white text-xl md:text-3xl py-1'}
                                        ${isActive ? 'blur-none drop-shadow-lg' : 'blur-[0.5px]'}
                                    `}
                                >
                                    {line.text}
                                </p>
                            );
                        })
                    ) : (
                        // MODO TEXTO PLANO
                        <div className="whitespace-pre-wrap text-lg md:text-2xl font-bold text-white/80 leading-loose opacity-90 px-4 md:px-12 text-center">
                            {plainLyrics}
                        </div>
                    )}
                </div>
            </div>
            
            {/* Máscaras de degradado (Fades) */}
            <div className="fixed top-24 left-0 right-0 h-24 bg-gradient-to-b from-[#0a1f3a]/80 to-transparent pointer-events-none z-10"/>
            <div className="fixed bottom-0 left-0 right-0 h-40 bg-gradient-to-t from-[#0a1f3a] to-transparent pointer-events-none z-10"/>
        </div>
    );
});
// --- VISTA DE MEMBRESÍA ACTUALIZADA (Con botón a Tienda) ---
const MembershipView = React.memo(({ setToast, isProUser, daysRemaining, supabase, session, fetchData, userStats, setView }) => {
    const { theme } = useTheme();
    const [code, setCode] = useState('');
    const [isAdLoading, setIsAdLoading] = useState(false);
    const [redeemLoading, setRedeemLoading] = useState(false); 

    const handleRedeem = async (e) => {
        e.preventDefault();
        const cleanCode = code.replace(/\s+/g, '').trim();
        if (cleanCode.length < 5) { setToast("Código inválido"); return; }
  
        setRedeemLoading(true);

        try {
            const { data: codeData, error: codeError } = await supabase.from('membership_codes').select('*').eq('code', cleanCode).single();
            if (codeError || !codeData || codeData.is_redeemed) {
                setToast("Código inválido o ya usado."); setRedeemLoading(false); return;
            }

            const monthsToAdd = codeData.months;
            const now = new Date();
            let newExpire = userStats.pro_expires_at && new Date(userStats.pro_expires_at) > now ? new Date(userStats.pro_expires_at) : now;
            newExpire.setMonth(newExpire.getMonth() + monthsToAdd);
            const newPoints = (userStats.soundly_points || 0) + 100;
            
            await supabase.from('profiles').update({ 
                membership_type: 'pro',
                pro_expires_at: newExpire.toISOString(),
                soundly_points: newPoints
            }).eq('id', session.user.id);
            await supabase.from('membership_codes').update({ is_redeemed: true }).eq('code', cleanCode);

            setToast(`¡Canjeado! +${monthsToAdd} meses y +100 Soundly Points.`);
            setCode('');
            fetchData(session.user.id);
        } catch (error) { console.error(error);
            setToast("Error al canjear."); } 
        finally { setRedeemLoading(false); }
    };

    const handleWatchAd = async (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        if(isAdLoading) return;
        
        setIsAdLoading(true);
        try {
            const script = document.createElement('script');
            script.type = 'text/javascript';
            script.src = '//pl28218579.effectivegatecpm.com/83/97/45/8397452e9960d3e117e74b1853cc3d6a.js';
            document.body.appendChild(script);
        } catch (error) { 
            console.error(error);
            setToast("Error inicializando anuncio.");
        }

        setTimeout(async () => {
            const now = new Date();
            const lastAdDate = userStats.last_ad_watched_at ? new Date(userStats.last_ad_watched_at) : null;
            let currentAdsToday = userStats.ads_watched_today || 0;
            let currentStreak = userStats.streak_days || 0;
            let pointsToAdd = 15; 
            let msg = "¡Has ganado +15 Soundly Points!";
            const isSameDay = lastAdDate && lastAdDate.toDateString() === now.toDateString();
            const isYesterday = lastAdDate && new Date(now.setDate(now.getDate() - 1)).toDateString() === lastAdDate.toDateString();

            if (!isSameDay) {
                currentAdsToday = 0; 
                if (!isYesterday && lastAdDate) {
                    currentStreak = 0;
                    setToast("¡Racha perdida! Empiezas de nuevo.");
                }
            }
            currentAdsToday += 1; 

            if (currentAdsToday === 10) {
                currentStreak += 1;
                msg = `¡Día completado! Llevas ${currentStreak}/7 días.`;
                if (currentStreak >= 7) {
                    currentStreak = 0;
                    const currentExpire = userStats.pro_expires_at && new Date(userStats.pro_expires_at) > new Date() ? new Date(userStats.pro_expires_at) : new Date();
                    currentExpire.setDate(currentExpire.getDate() + 14);
                    await supabase.from('profiles').update({ membership_type: 'pro', pro_expires_at: currentExpire.toISOString() }).eq('id', session.user.id);
                    msg = "🎉 ¡DESAFÍO COMPLETADO! Ganaste 14 días de PRO gratis.";
                }
            } else if (currentAdsToday > 10) { msg = "Has ganado +15 Soundly Points (Límite diario de racha alcanzado)."; }

            const newTotalPoints = (userStats.soundly_points || 0) + pointsToAdd;
            await supabase.from('profiles').update({ soundly_points: newTotalPoints, ads_watched_today: currentAdsToday, streak_days: currentStreak, last_ad_watched_at: new Date().toISOString() }).eq('id', session.user.id);
            setIsAdLoading(false); setToast(msg); fetchData(session.user.id); 
        }, 5000); 
    };

    const adsProgress = Math.min((userStats.ads_watched_today || 0) * 10, 100); 
    const streakProgress = userStats.streak_days || 0;

    return (
        <div className="max-w-5xl mx-auto pb-12 px-4 md:px-0">
             
             {/* --- BOTÓN ACCESO A TIENDA (ACTUALIZADO AL COLOR SOUNDLY) --- */}
             <div className="flex justify-end mb-6">
                <button 
                    onClick={() => setView('store')}
                    className="w-full md:w-auto bg-[#0a1f3a] hover:bg-blue-800 text-white font-black py-3 px-8 rounded-xl shadow-lg shadow-blue-900/30 flex items-center justify-center gap-2 transition-all active:scale-95 border border-white/10"
                >
                    <DollarSign size={20} strokeWidth={3}/> IR A LA TIENDA
                </button>
             </div>

             {/* Banner de Estado PRO */}
             {isProUser ? (
                 <div className="bg-gradient-to-r from-[#0a1f3a] to-blue-800 p-4 md:p-8 rounded-2xl mb-8 shadow-2xl relative overflow-hidden border border-blue-400/20">
                     <div className="relative z-10 flex flex-col md:flex-row justify-between items-end gap-4">
                        <div>
                            <h1 className="text-3xl md:text-4xl font-black text-white mb-2 flex items-center gap-3"><Check size={40} className="text-blue-300"/> Plan PRO Activo</h1>
                            <p className="text-blue-100 font-bold">Te quedan {daysRemaining} días</p>
                        </div>
                        <div className="bg-black/30 backdrop-blur-md p-4 rounded-xl text-right min-w-[150px]">
                             <p className="text-xs text-blue-200 uppercase tracking-widest mb-1">Tu saldo</p>
                             <p className="text-3xl font-black text-[#0a1f3a] flex items-center gap-2 justify-end">{userStats.soundly_points || 0} <SoundlyCoin size={28}/></p>
                        </div>
                     </div>
                 </div>
             ) : (
                <div className="bg-gradient-to-r from-[#0a1f3a] to-blue-800 p-4 md:p-8 rounded-2xl mb-8 shadow-2xl relative overflow-hidden flex flex-col md:flex-row justify-between items-center gap-4">
                    <div>
                        <h1 className="text-3xl md:text-4xl font-black text-white mb-2 flex items-center gap-3"><Crown size={40} className="text-white"/> Membresía Soundly</h1>
                        <p className="text-blue-100 text-sm">Gestiona tu estado y tus puntos.</p>
                    </div>
                    <div className="bg-black/30 backdrop-blur-md p-4 rounded-xl text-right min-w-[150px]">
                         <p className="text-xs text-blue-200 uppercase tracking-widest mb-1">Tu saldo</p>
                         <p className="text-3xl font-black text-[#0a1f3a] flex items-center gap-2 justify-end">{userStats.soundly_points || 0} <SoundlyCoin size={28}/></p>
                    </div>
                </div>
             )}

             {/* Desafío Semanal */}
             <div className="bg-[#181818] rounded-xl border border-white/5 p-4 md:p-6 mb-8 relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition"><Zap size={150} /></div>
                
                <div className="relative z-10">
                    <h2 className="text-2xl font-bold text-white mb-2 flex items-center gap-2"><CalendarCheck className="text-[#0a1f3a]"/> Desafío Semanal: Consigue PRO Gratis</h2>
                    <p className="text-gray-400 mb-6 text-sm max-w-2xl">
                        Mira 10 anuncios al día durante 7 días seguidos y gana <strong>14 días de Soundly PRO</strong>.
                    </p>

                    <div className="flex flex-col md:flex-row gap-8 items-center bg-black/20 p-4 md:p-6 rounded-xl">
                        <div className="flex-1 w-full">
                            <div className="flex justify-between text-sm mb-2 font-bold text-gray-300">
                                <span>Racha Actual</span>
                                <span className="text-[#0a1f3a]">{streakProgress} / 7 días</span>
                            </div>
                            <div className="h-4 bg-gray-700 rounded-full overflow-hidden">
                                <div className={`h-full bg-[#0a1f3a] transition-all duration-500`} style={{ width: `${(streakProgress / 7) * 100}%` }}></div>
                            </div>
                            <div className="flex justify-between mt-2">
                                {[...Array(7)].map((_, i) => (
                                    <div key={i} className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 ${i < streakProgress ? 'bg-[#0a1f3a] border-[#0a1f3a] text-white' : 'border-gray-600 text-gray-600'}`}>
                                        {i + 1}
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="flex-1 w-full border-l-0 md:border-l border-white/10 md:pl-8">
                            <div className="flex justify-between text-sm mb-2 text-gray-400">
                                <span>Progreso Hoy</span>
                                <span className="text-white font-bold">{userStats.ads_watched_today || 0} / 10 anuncios</span>
                            </div>
                            <div className="h-2 bg-gray-700 rounded-full mb-4 overflow-hidden">
                                <div className={`h-full bg-[#0a1f3a] transition-all duration-300`} style={{ width: `${adsProgress}%` }}></div>
                            </div>
                            <button onClick={handleWatchAd} disabled={isAdLoading} className="w-full bg-orange-500 text-black font-bold p-3 rounded-lg hover:bg-orange-400 transition flex items-center justify-center gap-2 shadow-lg hover:shadow-orange-500/20 active:scale-95">
                                {isAdLoading ? <Loader className="animate-spin" size={20}/> : <><Zap size={20} fill="black"/> Ver Anuncio (+15 <SoundlyCoin size={14} className="text-black"/>)</>}
                            </button>
                        </div>
                    </div>
                </div>
             </div>

             <div className="grid md:grid-cols-2 gap-8">
                {/* --- COLUMNA IZQUIERDA: CANJEAR CÓDIGO --- */}
                <div className="bg-[#181818] p-4 md:p-8 rounded-xl border border-white/5">
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2 text-white"><Gift className="text-[#0a1f3a]"/> Canjear Código</h2>
                    <form onSubmit={handleRedeem} className="flex flex-col sm:flex-row gap-2">
                        <input value={code} onChange={e=>setCode(e.target.value)} placeholder="Introduce tu código..." className="flex-1 bg-[#2a2a2a] rounded-lg px-4 py-3 outline-none text-white focus:ring-2 focus:ring-purple-500 transition"/>
                        <button type="submit" disabled={redeemLoading} className="bg-[#0a1f3a] hover:bg-blue-500 font-bold px-6 py-3 rounded-lg transition disabled:opacity-50 text-white">
                            {redeemLoading ? <Loader className="animate-spin" size={20}/> : 'Canjear'}
                        </button>
                    </form>
                    
                    <div className="mt-6 pt-6 border-t border-white/5">
                        <p className="text-sm text-gray-400 mb-2">¿No tienes un código?</p>
                        <button 
                            onClick={() => setView('store')}
                            className="text-[#0a1f3a] hover:text-blue-300 text-sm font-bold flex items-center gap-1"
                        >
                            <ExternalLink size={14}/> Visitar la Tienda para comprar códigos
                        </button>
                    </div>
                </div>

                {/* --- COLUMNA DERECHA: APOYAR Y COMUNIDAD --- */}
                <div className="bg-[#181818] p-4 md:p-8 rounded-xl border border-white/5 flex flex-col h-full">
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2 text-white">
                        <Heart className="text-[#0a1f3a]" /> Apoya el Proyecto
                    </h2>
                    
                    <div className="bg-gradient-to-br from-[#0a1f3a]/50 to-purple-900/20 p-5 rounded-xl border border-purple-500/20 mb-6 flex-1 flex flex-col justify-center">
                        <h3 className="text-white font-bold text-sm mb-2 flex items-center gap-2">
                            <Gift size={16} className="text-purple-400"/> Donaciones
                        </h3>
                        <p className="text-gray-300 text-xs mb-4 leading-relaxed">
                            Soundly se mantiene gracias a la comunidad.
                            <br/>
                            <span className="text-orange-300 block mt-2 bg-orange-500/10 p-2 rounded border border-orange-500/20">
                                ⚠️ <strong>Importante:</strong> Si donas, no olvides escribir tu <u>correo electrónico</u> en la nota de la donación.
                            </span>
                        </p>
                        
                        <a 
                            href="https://paypal.me/SoundlyES"
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="w-full bg-purple-600 hover:bg-purple-500 text-white font-bold py-3 rounded-lg transition shadow-lg shadow-purple-900/20 flex items-center justify-center gap-2 group"
                        >
                            <Heart size={18} className="group-hover:scale-110 transition-transform fill-white/20"/> 
                            Contribuir al Proyecto
                        </a>
                    </div>
                </div>
             </div>
        </div>
    );
});
// --- COMPONENTE DE PERFIL DE USUARIO EN COMUNIDAD ---
const CommunityUserProfile = React.memo(({ 
  user, 
  session, 
  supabase, 
  setToast, 
  onBack,
  playSong,
  addToQueue,
  setView,
  setCommunitySelectedUser
}) => {
  const [publicPlaylists, setPublicPlaylists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [showFollowers, setShowFollowers] = useState(false);
  const [showFollowing, setShowFollowing] = useState(false);
  const [followersList, setFollowersList] = useState([]);
  const [followingList, setFollowingList] = useState([]);

  useEffect(() => {
    const fetchUserData = async () => {
      setLoading(true);
      try {
        // Verificar si el usuario actual sigue a este usuario
        if (session) {
          const { data: followData } = await supabase
            .from('follows')
            .select('*')
            .eq('follower_id', session.user.id)
            .eq('following_id', user.id)
            .single();
          
          setIsFollowing(!!followData);
        }

        // Obtener contadores de seguidores/siguiendo
        const { count: followers } = await supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('following_id', user.id);
        
        const { count: following } = await supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('follower_id', user.id);
        
        setFollowersCount(followers || 0);
        setFollowingCount(following || 0);

        // Obtener playlists públicas del usuario
        const { data } = await supabase
          .from('playlists')
          .select('*, songs:playlist_songs(*)')
          .eq('user_id', user.id)
          .eq('is_public', true);
        
        if (data) {
          setPublicPlaylists(data);
        }
      } catch (error) {
        console.error("Error al cargar datos del usuario:", error);
      } finally {
        setLoading(false);
      }
    };
    
    fetchUserData();
  }, [user.id, supabase, session]);

  const handleFollow = async () => {
    if (!session) return;
    
    try {
      if (isFollowing) {
        // Dejar de seguir
        const { error } = await supabase
          .from('follows')
          .delete()
          .eq('follower_id', session.user.id)
          .eq('following_id', user.id);
        
        if (!error) {
          setIsFollowing(false);
          setFollowersCount(prev => Math.max(0, prev - 1));
          setToast(`Dejaste de seguir a ${user.username}`);
        }
      } else {
        // Seguir
        const { error } = await supabase
          .from('follows')
          .insert({
            follower_id: session.user.id,
            following_id: user.id,
            created_at: new Date().toISOString()
          });
        
        if (!error) {
          setIsFollowing(true);
          setFollowersCount(prev => prev + 1);
          setToast(`Ahora sigues a ${user.username}`);
        }
      }
    } catch (error) {
      console.error("Error al seguir/dejar de seguir:", error);
      setToast("Error al realizar la acción");
    }
  };

  const fetchFollowersList = async () => {
    const { data } = await supabase
      .from('follows')
      .select('follower_id, profiles!follows_follower_id_fkey(*)')
      .eq('following_id', user.id);
    
    if (data) {
      setFollowersList(data.map(item => item.profiles));
      setShowFollowers(true);
    }
  };

  const fetchFollowingList = async () => {
    const { data } = await supabase
      .from('follows')
      .select('following_id, profiles!follows_following_id_fkey(*)')
      .eq('follower_id', user.id);
    
    if (data) {
      setFollowingList(data.map(item => item.profiles));
      setShowFollowing(true);
    }
  };

  const handleSavePlaylist = async (playlist) => {
    if (!session) {
      setToast("Debes iniciar sesión para guardar playlists");
      return;
    }

    try {
      // Verificar si ya tienes esta playlist
      const { data: existingPlaylists } = await supabase
        .from('playlists')
        .select('*')
        .eq('user_id', session.user.id)
        .eq('name', playlist.name)
        .single();

      if (existingPlaylists) {
        setToast(`Ya tienes una playlist llamada "${playlist.name}"`);
        return;
      }

      // Crear nueva playlist en tu biblioteca
      const { data: newPlaylist, error: createError } = await supabase
        .from('playlists')
        .insert([
          {
            user_id: session.user.id,
            name: playlist.name,
            description: playlist.description ? `${playlist.description} (Compartida por ${user.username})` : `Compartida por ${user.username}`,
            cover_url: playlist.cover_url,
            is_public: false,
            downloaded_from: user.id
          }
        ])
        .select()
        .single();

      if (createError) throw createError;

      // Copiar todas las canciones
      if (playlist.songs && playlist.songs.length > 0) {
        const songsToInsert = playlist.songs.map(song => ({
          playlist_id: newPlaylist.id,
          video_id: song.video_id,
          title: song.title,
          channel: song.channel,
          img: song.img,
          duration: song.duration || "3:45"
        }));

        const { error: songsError } = await supabase
          .from('playlist_songs')
          .insert(songsToInsert);

        if (songsError) throw songsError;
      }

      // Incrementar contador de descargas en la playlist original
      const { error: updateError } = await supabase
        .from('playlists')
        .update({ 
          downloads: (playlist.downloads || 0) + 1 
        })
        .eq('id', playlist.id);

      if (updateError) {
        console.error("Error al actualizar contador de descargas:", updateError);
      }

      setToast(`Playlist "${playlist.name}" guardada en tu biblioteca`);
      
      // Recargar playlists para mostrar el contador actualizado
      const { data: updatedPlaylists } = await supabase
        .from('playlists')
        .select('*, songs:playlist_songs(*)')
        .eq('user_id', user.id)
        .eq('is_public', true);
      
      if (updatedPlaylists) {
        setPublicPlaylists(updatedPlaylists);
      }

    } catch (error) {
      console.error("Error al guardar playlist:", error);
      setToast("Error al guardar la playlist");
    }
  };

  return (
    <div className="pb-10">
      <div className="flex items-center gap-3 mb-6">
        <button 
          onClick={onBack}
          className="text-gray-400 hover:text-white p-2"
        >
          <SkipBack size={24}/>
        </button>
        <h1 className="text-2xl font-bold text-white">Perfil de {user.username}</h1>
      </div>

      <div className="bg-gradient-to-b from-[#0a1f3a]/30 to-transparent p-6 md:p-8 rounded-xl mb-8">
        <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
          <img
            src={user.avatar_url || `https://ui-avatars.com/api/?name=${user.username}`}
            className="w-32 h-32 md:w-40 md:h-40 rounded-full object-cover border-4 border-white/10 shadow-xl"
          />
          <div className="flex-1 text-center md:text-left">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4">
              <div>
                <h2 className="text-3xl font-bold text-white mb-2">{user.username}</h2>
                {user.biography && (
                  <p className="text-gray-300 mb-4 max-w-2xl">{user.biography}</p>
                )}
              </div>
              
              {session && session.user.id !== user.id && (
                <button
                  onClick={handleFollow}
                  className={`px-6 py-2 rounded-full font-bold transition ${
                    isFollowing 
                      ? 'bg-gray-700 hover:bg-gray-600 text-white' 
                      : 'bg-[#0a1f3a] hover:bg-blue-500 text-white'
                  }`}
                >
                  {isFollowing ? (
                    <>
                      <UserMinus size={16} className="inline mr-2"/>
                      Dejar de seguir
                    </>
                  ) : (
                    <>
                      <UserPlus size={16} className="inline mr-2"/>
                      Seguir
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-4">
              <button 
                onClick={fetchFollowersList}
                className="flex flex-col items-center bg-black/30 px-4 py-2 rounded-lg hover:bg-black/40 transition cursor-pointer"
              >
                <span className="font-bold text-white text-xl">{followersCount}</span>
                <span className="text-sm text-gray-400">Seguidores</span>
              </button>

              <button 
                onClick={fetchFollowingList}
                className="flex flex-col items-center bg-black/30 px-4 py-2 rounded-lg hover:bg-black/40 transition cursor-pointer"
              >
                <span className="font-bold text-white text-xl">{followingCount}</span>
                <span className="text-sm text-gray-400">Siguiendo</span>
              </button>

              <div className="flex flex-col items-center bg-black/30 px-4 py-2 rounded-lg">
                <div className="flex items-center gap-1">
                  <SoundlyCoin size={20}/>
                  <span className="font-bold text-white text-xl">{user.soundly_points || 0}</span>
                </div>
                <span className="text-sm text-gray-400">Soundly Points</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div>
        <h3 className="text-xl font-bold mb-4 text-white">Playlists Públicas</h3>
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader className="animate-spin text-[#0a1f3a]" size={32}/>
          </div>
        ) : publicPlaylists.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {publicPlaylists.map(playlist => (
              <div 
                key={playlist.id} 
                className="bg-[#181818] p-4 rounded-lg hover:bg-[#282828] transition group"
              >
                <div 
                  className="relative aspect-square mb-4 cursor-pointer"
                  onClick={() => {
                    setToast(`Playlist: ${playlist.name} - ${playlist.songs?.length || 0} canciones`);
                  }}
                >
                  {playlist.cover_url ? (
                    <img 
                      src={playlist.cover_url} 
                      className="w-full h-full object-cover rounded-md"
                    />
                  ) : (
                    <div className="w-full h-full bg-[#333] rounded-md flex items-center justify-center">
                      <ListMusic size={48} className="text-gray-600"/>
                    </div>
                  )}
                </div>
                <h4 className="font-bold text-white truncate">{playlist.name}</h4>
                <div className="flex justify-between items-center mt-2">
                  <p className="text-sm text-gray-400">
                    {playlist.songs?.length || 0} canciones
                    {playlist.downloads > 0 && (
                      <span className="ml-2 text-xs text-[#0a1f3a]">
                        • {playlist.downloads} descarga{playlist.downloads !== 1 ? 's' : ''}
                      </span>
                    )}
                  </p>
                  <button
                    onClick={() => handleSavePlaylist(playlist)}
                    className="text-xs bg-[#0a1f3a] hover:bg-blue-500 text-white px-3 py-1 rounded-full transition opacity-0 group-hover:opacity-100"
                  >
                    Guardar
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-[#181818] rounded-xl p-8 text-center">
            <p className="text-gray-500 italic">
              Este usuario no tiene playlists públicas.
            </p>
          </div>
        )}
      </div>

      {/* --- MODALES --- */}
      {showFollowers && (
        <UsersListModal
          title={`Seguidores de ${user.username}`}
          users={followersList}
          onClose={() => setShowFollowers(false)}
          onUserClick={(clickedUser) => {
            setCommunitySelectedUser(clickedUser);
            setView('community-profile');
          }}
        />
      )}

      {showFollowing && (
        <UsersListModal
          title={`Siguiendo ${user.username}`}
          users={followingList}
          onClose={() => setShowFollowing(false)}
          onUserClick={(clickedUser) => {
            setCommunitySelectedUser(clickedUser);
            setView('community-profile');
          }}
        />
      )}
    </div>
  );
});

// --- VISTA DE COMUNIDAD ---
const CommunityView = React.memo(({ session, supabase, setView, setCommunitySelectedUser, setToast, userStats, fetchData, playSong, addToQueue }) => {
  const [activeTab, setActiveTab] = useState('users'); 
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState(null); // NUEVO ESTADO

  useEffect(() => {
    const fetchRecommendedUsers = async () => {
        try {
            const { data } = await supabase.from('profiles').select('id, username, avatar_url, biography, soundly_points').neq('id', session.user.id).eq('privacy_public_stats', true).limit(10);
            if (data) setSearchResults([...data].sort(() => Math.random() - 0.5));
        } catch (error) { console.error(error); }
    };
    if (activeTab === 'users') fetchRecommendedUsers();
  }, [session, supabase, activeTab]);

  const handleSearch = async (e) => {
    e.preventDefault(); if (!searchQuery.trim()) return; setLoading(true);
    try {
      const { data } = await supabase.from('profiles').select('id, username, avatar_url, biography, soundly_points').ilike('username', `%${searchQuery}%`).neq('id', session.user.id).limit(20);
      setSearchResults(data || []);
    } catch (error) { setToast("Error al buscar"); } finally { setLoading(false); }
  };

  // Si hay un grupo seleccionado, mostramos su detalle
  if (selectedGroup) {
      return <GroupDetailView group={selectedGroup} session={session} supabase={supabase} onBack={()=>setSelectedGroup(null)} userStats={userStats} fetchData={fetchData} playSong={playSong} addToQueue={addToQueue} setToast={setToast} />;
  }

  return (
    <div className="pb-10">
      <h1 className="text-3xl font-bold mb-6 flex items-center gap-3"><Users size={32} className="text-[#0a1f3a]"/> Comunidad</h1>
      
      <div className="flex flex-wrap gap-2 mb-6">
        <button onClick={() => setActiveTab('users')} className={`px-4 py-2 rounded-full font-bold ${activeTab === 'users' ? 'bg-[#0a1f3a] text-white' : 'bg-[#282828] text-gray-400'}`}>Usuarios</button>
        <button onClick={() => setActiveTab('groups')} className={`px-4 py-2 rounded-full font-bold ${activeTab === 'groups' ? 'bg-[#0a1f3a] text-white' : 'bg-[#282828] text-gray-400'}`}>Grupos</button>
        <button onClick={() => setActiveTab('top')} className={`px-4 py-2 rounded-full font-bold ${activeTab === 'top' ? 'bg-[#0a1f3a] text-white' : 'bg-[#282828] text-gray-400'}`}>Top Global</button>
      </div>

      {activeTab === 'users' && (
        <>
          <form onSubmit={handleSearch} className="relative mb-8"><Search className="absolute left-4 top-3.5 text-gray-400" size={20}/><input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Buscar usuarios..." className="w-full bg-[#2a2a2a] rounded-full py-3.5 pl-12 pr-4 text-white outline-none"/><button type="submit" className="absolute right-3 top-2.5 bg-[#0a1f3a] text-white px-4 py-1.5 rounded-full text-sm font-bold">Buscar</button></form>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
             {searchResults.map(user => (
                <div key={user.id} onClick={() => { setCommunitySelectedUser(user); setView('community-profile'); }} className="bg-[#181818] p-4 rounded-lg hover:bg-[#282828] cursor-pointer">
                  <div className="flex items-center gap-3"><img src={user.avatar_url || `https://ui-avatars.com/api/?name=${user.username}`} className="w-12 h-12 rounded-full object-cover"/><h3 className="font-bold text-white">{user.username}</h3></div>
                </div>
             ))}
          </div>
        </>
      )}

      {/* Renderizamos el componente de lista de grupos si la tab es groups */}
      {activeTab === 'groups' && <GroupsView session={session} supabase={supabase} setView={setView} setToast={setToast} userStats={userStats} fetchData={fetchData} onSelectGroup={setSelectedGroup}/>}

      {activeTab === 'top' && <TopGlobalView supabase={supabase} session={session} />}
    </div>
  );
});

const StoreView = React.memo(() => {
    const { theme } = useTheme();
    
    return (
        <div className="max-w-5xl mx-auto pb-12 px-4 md:px-0">
            <h1 className="text-3xl md:text-4xl font-bold mb-8 flex items-center gap-3">
                <DollarSign size={40} className="text-[#0a1f3a]"/> Soundly Store
            </h1>
            
            {/* SECCIÓN DE PLANES PRO */}
            <h2 className="text-2xl font-bold mb-6 text-white">Planes PRO</h2>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
                {/* Plan 1 mes */}
                <div className="bg-gradient-to-br from-[#0a1f3a] to-blue-800 p-6 rounded-xl border border-blue-400/20 relative overflow-hidden">
                    <div className="relative z-10">
                        <h3 className="text-xl font-bold mb-2 text-white">Soundly Pro</h3>
                        <div className="mb-4">
                            <span className="text-4xl font-black text-white">1.50€</span>
                            <span className="text-gray-300 ml-2">/ mes</span>
                        </div>
                        <ul className="space-y-2 mb-6 text-sm text-blue-100">
                            <li className="flex items-center gap-2"><Check size={14}/> Playlists ilimitadas</li>
                            <li className="flex items-center gap-2"><Check size={14}/> Cola persistente</li>
                            <li className="flex items-center gap-2"><Check size={14}/> Estadísticas avanzadas</li>
                            <li className="flex items-center gap-2"><Check size={14}/> Perfil personalizado</li>
                        </ul>
                        <div>
                            <style>{`.pp-LRF32RM367TG4{text-align:center;border:none;border-radius:0.25rem;min-width:11.625rem;padding:0 2rem;height:2.625rem;font-weight:bold;background-color:#FFD140;color:#000000;font-family:"Helvetica Neue",Arial,sans-serif;font-size:1rem;line-height:1.25rem;cursor:pointer;}`}</style>
                            <form action="https://www.paypal.com/ncp/payment/LRF32RM367TG4" method="post" target="_blank" style={{display:'inline-grid',justifyItems:'center',alignContent:'start',gap:'0.5rem'}}>
                                <input className="pp-LRF32RM367TG4" type="submit" value="Comprar ahora" />
                                <img src="https://www.paypalobjects.com/images/Debit_Credit_APM.svg" alt="cards" />
                                <section style={{fontSize: '0.75rem'}}> Tecnología de <img src="https://www.paypalobjects.com/paypal-ui/logos/svg/paypal-wordmark-color.svg" alt="paypal" style={{height:'0.875rem',verticalAlign:'middle'}}/></section>
                            </form>
                        </div>
                    </div>
                </div>

                {/* Plan 3 meses */}
                <div className="bg-gradient-to-br from-[#0a1f3a] to-blue-800 p-6 rounded-xl border border-blue-400/20 relative overflow-hidden">
                    <div className="relative z-10">
                        <h3 className="text-xl font-bold mb-2 text-white">3 meses</h3>
                        <div className="mb-4">
                            <span className="text-4xl font-black text-white">3€</span>
                            <span className="text-gray-300 ml-2">/ 3 meses</span>
                        </div>
                        <ul className="space-y-2 mb-6 text-sm text-blue-100">
                            <li className="flex items-center gap-2"><Check size={14}/> Todo lo del plan mensual</li>
                            <li className="flex items-center gap-2"><Check size={14}/> Ahorras 1.50€</li>
                            <li className="flex items-center gap-2"><Check size={14}/> +500 Soundly Points</li>
                            <li className="flex items-center gap-2"><Check size={14}/> Soporte prioritario</li>
                        </ul>
                        <div>
                            <style>{`.pp-5RAN57S5DHLQ8{text-align:center;border:none;border-radius:0.25rem;min-width:11.625rem;padding:0 2rem;height:2.625rem;font-weight:bold;background-color:#FFD140;color:#000000;font-family:"Helvetica Neue",Arial,sans-serif;font-size:1rem;line-height:1.25rem;cursor:pointer;}`}</style>
                            <form action="https://www.paypal.com/ncp/payment/5RAN57S5DHLQ8" method="post" target="_blank" style={{display:'inline-grid',justifyItems:'center',alignContent:'start',gap:'0.5rem'}}>
                                <input className="pp-5RAN57S5DHLQ8" type="submit" value="Comprar ahora" />
                                <img src="https://www.paypalobjects.com/images/Debit_Credit_APM.svg" alt="cards" />
                                <section style={{fontSize: '0.75rem'}}> Tecnología de <img src="https://www.paypalobjects.com/paypal-ui/logos/svg/paypal-wordmark-color.svg" alt="paypal" style={{height:'0.875rem',verticalAlign:'middle'}}/></section>
                            </form>
                        </div>
                    </div>
                </div>

                {/* Plan 6 meses */}
                <div className="bg-gradient-to-br from-[#0a1f3a] to-blue-800 p-6 rounded-xl border border-blue-400/20 relative overflow-hidden">
                    <div className="relative z-10">
                        <h3 className="text-xl font-bold mb-2 text-white">6 meses</h3>
                        <div className="mb-4">
                            <span className="text-4xl font-black text-white">6€</span>
                            <span className="text-gray-300 ml-2">/ 6 meses</span>
                        </div>
                        <ul className="space-y-2 mb-6 text-sm text-blue-100">
                            <li className="flex items-center gap-2"><Check size={14}/> Todo lo del plan mensual</li>
                            <li className="flex items-center gap-2"><Check size={14}/> Ahorras 3€</li>
                            <li className="flex items-center gap-2"><Check size={14}/> +2000 Soundly Points</li>
                            <li className="flex items-center gap-2"><Check size={14}/> Soporte prioritario</li>
                        </ul>
                        <div>
                            <style>{`.pp-GY76YRCJH2R4S{text-align:center;border:none;border-radius:0.25rem;min-width:11.625rem;padding:0 2rem;height:2.625rem;font-weight:bold;background-color:#FFD140;color:#000000;font-family:"Helvetica Neue",Arial,sans-serif;font-size:1rem;line-height:1.25rem;cursor:pointer;}`}</style>
                            <form action="https://www.paypal.com/ncp/payment/GY76YRCJH2R4S" method="post" target="_blank" style={{display:'inline-grid',justifyItems:'center',alignContent:'start',gap:'0.5rem'}}>
                                <input className="pp-GY76YRCJH2R4S" type="submit" value="Comprar ahora" />
                                <img src="https://www.paypalobjects.com/images/Debit_Credit_APM.svg" alt="cards" />
                                <section style={{fontSize: '0.75rem'}}> Tecnología de <img src="https://www.paypalobjects.com/paypal-ui/logos/svg/paypal-wordmark-color.svg" alt="paypal" style={{height:'0.875rem',verticalAlign:'middle'}}/></section>
                            </form>
                        </div>
                    </div>
                </div>

                {/* Plan 12 meses */}
                <div className="bg-gradient-to-br from-[#0a1f3a] to-blue-800 p-6 rounded-xl border border-blue-400/20 relative overflow-hidden">
                    <div className="relative z-10">
                        <h3 className="text-xl font-bold mb-2 text-white">12 meses</h3>
                        <div className="mb-4">
                            <span className="text-4xl font-black text-white">9.99€</span>
                            <span className="text-gray-300 ml-2">/ año</span>
                        </div>
                        <ul className="space-y-2 mb-6 text-sm text-blue-100">
                            <li className="flex items-center gap-2"><Check size={14}/> Todo lo del plan mensual</li>
                            <li className="flex items-center gap-2"><Check size={14}/> Ahorras +8€</li>
                            <li className="flex items-center gap-2"><Check size={14}/> +10.000 Soundly Points</li>
                            <li className="flex items-center gap-2"><Check size={14}/> Soporte prioritario</li>
                        </ul>
                        <div>
                            <style>{`.pp-X4CEUPA67DVAC{text-align:center;border:none;border-radius:0.25rem;min-width:11.625rem;padding:0 2rem;height:2.625rem;font-weight:bold;background-color:#FFD140;color:#000000;font-family:"Helvetica Neue",Arial,sans-serif;font-size:1rem;line-height:1.25rem;cursor:pointer;}`}</style>
                            <form action="https://www.paypal.com/ncp/payment/X4CEUPA67DVAC" method="post" target="_blank" style={{display:'inline-grid',justifyItems:'center',alignContent:'start',gap:'0.5rem'}}>
                                <input className="pp-X4CEUPA67DVAC" type="submit" value="Comprar ahora" />
                                <img src="https://www.paypalobjects.com/images/Debit_Credit_APM.svg" alt="cards" />
                                <section style={{fontSize: '0.75rem'}}> Tecnología de <img src="https://www.paypalobjects.com/paypal-ui/logos/svg/paypal-wordmark-color.svg" alt="paypal" style={{height:'0.875rem',verticalAlign:'middle'}}/></section>
                            </form>
                        </div>
                    </div>
                </div>
            </div>

            {/* NUEVA SECCIÓN: SOUNDLY POINTS - DISEÑO MEJORADO */}
            <div className="mb-12">
                <div className="flex items-center justify-between mb-6">
                    <h2 className="text-2xl font-bold text-white">Soundly Points</h2>
                    <div className="flex items-center gap-2 text-amber-300">
                        <SoundlyCoin size={24} />
                        <span className="text-sm font-bold">Tu moneda virtual</span>
                    </div>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                    {/* 500 Soundly Points */}
                    <div className="bg-gradient-to-br from-amber-900/80 to-amber-700/80 p-5 rounded-xl border border-amber-500/30 relative overflow-hidden group hover:scale-[1.02] transition-transform duration-300">
                        <div className="relative z-10">
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2">
                                    <SoundlyCoin size={28} className="text-amber-300" />
                                    <h3 className="text-lg font-bold text-white">500 SP</h3>
                                </div>
                                <div className="bg-black/30 px-3 py-1 rounded-full">
                                    <span className="text-amber-300 font-bold text-sm">0.55€</span>
                                </div>
                            </div>
                            
                            <div className="mb-4">
                                <div className="text-amber-200 text-xs mb-2">Perfecto para empezar</div>
                                <div className="text-white text-sm font-medium">Añade puntos a tu cuenta</div>
                            </div>
                            
                            <div className="text-center">
                                <style>{`.pp-XEWUS45DH97VA{text-align:center;border:none;border-radius:0.25rem;min-width:100%;padding:0.75rem 1rem;height:auto;font-weight:bold;background-color:#FFD140;color:#000000;font-family:"Helvetica Neue",Arial,sans-serif;font-size:0.875rem;line-height:1.25rem;cursor:pointer;transition:all 0.2s;}`}</style>
                                <form action="https://www.paypal.com/ncp/payment/XEWUS45DH97VA" method="post" target="_blank" style={{display:'block'}}>
                                    <input className="pp-XEWUS45DH97VA hover:bg-amber-300 active:scale-95" type="submit" value="Comprar 500 SP" />
                                </form>
                            </div>
                        </div>
                    </div>

                    {/* 1250 Soundly Points */}
                    <div className="bg-gradient-to-br from-amber-800/80 to-amber-600/80 p-5 rounded-xl border border-amber-500/30 relative overflow-hidden group hover:scale-[1.02] transition-transform duration-300">
                        <div className="relative z-10">
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2">
                                    <SoundlyCoin size={28} className="text-amber-300" />
                                    <h3 className="text-lg font-bold text-white">1250 SP</h3>
                                </div>
                                <div className="bg-black/30 px-3 py-1 rounded-full">
                                    <span className="text-amber-300 font-bold text-sm">1.10€</span>
                                </div>
                            </div>
                            
                            <div className="mb-4">
                                <div className="text-amber-200 text-xs mb-2">+250 puntos extra</div>
                                <div className="text-white text-sm font-medium">Gran cantidad de puntos </div>
                            </div>
                            
                            <div className="text-center">
                                <style>{`.pp-8PK8X25TPFDGL{text-align:center;border:none;border-radius:0.25rem;min-width:100%;padding:0.75rem 1rem;height:auto;font-weight:bold;background-color:#FFD140;color:#000000;font-family:"Helvetica Neue",Arial,sans-serif;font-size:0.875rem;line-height:1.25rem;cursor:pointer;transition:all 0.2s;}`}</style>
                                <form action="https://www.paypal.com/ncp/payment/8PK8X25TPFDGL" method="post" target="_blank" style={{display:'block'}}>
                                    <input className="pp-8PK8X25TPFDGL hover:bg-amber-300 active:scale-95" type="submit" value="Comprar 1250 SP" />
                                </form>
                            </div>
                        </div>
                    </div>

                    {/* 2800 Soundly Points */}
                    <div className="bg-gradient-to-br from-amber-700/80 to-amber-500/80 p-5 rounded-xl border border-amber-500/30 relative overflow-hidden group hover:scale-[1.02] transition-transform duration-300">
                        <div className="relative z-10">
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2">
                                    <SoundlyCoin size={28} className="text-amber-300" />
                                    <h3 className="text-lg font-bold text-white">2800 SP</h3>
                                </div>
                                <div className="bg-black/30 px-3 py-1 rounded-full">
                                    <span className="text-amber-300 font-bold text-sm">1.90€</span>
                                </div>
                            </div>
                            
                            <div className="mb-4">
                                <div className="text-amber-200 text-xs mb-2">+800 puntos extra</div>
                                <div className="text-white text-sm font-medium">La más popular entre los usuarios</div>
                            </div>
                            
                            <div className="text-center">
                                <style>{`.pp-NCVN47CAVTS52{text-align:center;border:none;border-radius:0.25rem;min-width:100%;padding:0.75rem 1rem;height:auto;font-weight:bold;background-color:#FFD140;color:#000000;font-family:"Helvetica Neue",Arial,sans-serif;font-size:0.875rem;line-height:1.25rem;cursor:pointer;transition:all 0.2s;}`}</style>
                                <form action="https://www.paypal.com/ncp/payment/NCVN47CAVTS52" method="post" target="_blank" style={{display:'block'}}>
                                    <input className="pp-NCVN47CAVTS52 hover:bg-amber-300 active:scale-95" type="submit" value="Comprar 2800 SP" />
                                </form>
                            </div>
                        </div>
                    </div>

                    {/* 5000 Soundly Points */}
                    <div className="bg-gradient-to-br from-amber-600/80 to-amber-400/80 p-5 rounded-xl border border-amber-500/30 relative overflow-hidden group hover:scale-[1.02] transition-transform duration-300">
                        <div className="relative z-10">
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2">
                                    <SoundlyCoin size={28} className="text-amber-300" />
                                    <h3 className="text-lg font-bold text-white">5000 SP</h3>
                                </div>
                                <div className="bg-black/30 px-3 py-1 rounded-full">
                                    <span className="text-amber-300 font-bold text-sm">2.70€</span>
                                </div>
                            </div>
                            
                            <div className="mb-4">
                                <div className="text-amber-200 text-xs mb-2">+2200 puntos extra</div>
                                <div className="text-white text-sm font-medium">Para usuarios avanzados</div>
                            </div>
                            
                            <div className="text-center">
                                <style>{`.pp-3PA923MPXHXT8{text-align:center;border:none;border-radius:0.25rem;min-width:100%;padding:0.75rem 1rem;height:auto;font-weight:bold;background-color:#FFD140;color:#000000;font-family:"Helvetica Neue",Arial,sans-serif;font-size:0.875rem;line-height:1.25rem;cursor:pointer;transition:all 0.2s;}`}</style>
                                <form action="https://www.paypal.com/ncp/payment/3PA923MPXHXT8" method="post" target="_blank" style={{display:'block'}}>
                                    <input className="pp-3PA923MPXHXT8 hover:bg-amber-300 active:scale-95" type="submit" value="Comprar 5000 SP" />
                                </form>
                            </div>
                        </div>
                    </div>

                    {/* 10000 Soundly Points */}
                    <div className="bg-gradient-to-br from-amber-500/80 to-yellow-400/80 p-5 rounded-xl border border-amber-500/30 relative overflow-hidden group hover:scale-[1.02] transition-transform duration-300">
                        <div className="relative z-10">
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2">
                                    <SoundlyCoin size={28} className="text-amber-300" />
                                    <h3 className="text-lg font-bold text-white">10000 SP</h3>
                                </div>
                                <div className="bg-black/30 px-3 py-1 rounded-full">
                                    <span className="text-amber-300 font-bold text-sm">4.99€</span>
                                </div>
                            </div>
                            
                            <div className="mb-4">
                                <div className="text-amber-200 text-xs mb-2">+5000 puntos extra</div>
                                <div className="text-white text-sm font-medium">Mejor relación calidad-precio</div>
                            </div>
                            
                            <div className="text-center">
                                <style>{`.pp-RYEYCP4CG8YFQ{text-align:center;border:none;border-radius:0.25rem;min-width:100%;padding:0.75rem 1rem;height:auto;font-weight:bold;background-color:#FFD140;color:#000000;font-family:"Helvetica Neue",Arial,sans-serif;font-size:0.875rem;line-height:1.25rem;cursor:pointer;transition:all 0.2s;}`}</style>
                                <form action="https://www.paypal.com/ncp/payment/RYEYCP4CG8YFQ" method="post" target="_blank" style={{display:'block'}}>
                                    <input className="pp-RYEYCP4CG8YFQ hover:bg-amber-300 active:scale-95" type="submit" value="Comprar 10000 SP" />
                                </form>
                            </div>
                        </div>
                    </div>
                </div>
                
                {/* Información sobre los puntos */}
                <div className="mt-6 bg-gradient-to-r from-amber-900/20 to-amber-700/20 p-4 rounded-lg border border-amber-500/20">
                    <div className="flex items-center gap-3 mb-2">
                        <Info size={18} className="text-amber-400" />
                        <h3 className="text-white font-bold">¿Para qué sirven los Soundly Points?</h3>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-amber-100">
                        <div className="flex items-center gap-2">
                            <Check size={14} className="text-amber-400" />
                            <span>Mejoran tu posición en el ranking global</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Check size={14} className="text-amber-400" />
                            <span>Desbloquean recompensas exclusivas</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Check size={14} className="text-amber-400" />
                            <span>Son válidos de por vida (no expiran)</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Check size={14} className="text-amber-400" />
                            <span>Los Soundly Points se añaden con el código que es enviado a tu correo electronico en un plazo maximo de 24h</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="bg-[#181818] rounded-xl p-6 border border-white/5">
                <h2 className="text-xl font-bold mb-4 flex items-center gap-2 text-white"><Info size={24} className="text-[#0a1f3a]"/> Información importante</h2>
                <div className="space-y-3 text-gray-300">
                    <p>• Después de la compra, recibirás un código de activación en tu email en un plazo de 24h.</p>
                    <p>• Debes canjear el código en la sección "Membresía" → "Canjear Código PRO".</p>
                    <p>• Los Soundly Points se añaden con el código que es enviado a tu correo electronico en un plazo maximo de 24h,cualquier problema
					con el código no olvide contactar con soporte.</p>
                    <p>• Los códigos son válidos por 365 días desde la compra.</p>
                    <p>• Para cualquier problema con la compra, contacta en nuestro <a href="https://discord.gg/ycsft7VS" target="_blank" rel="noopener noreferrer" className="text-[#0a1f3a] hover:text-blue-300 underline">Servidor de Discord</a>.</p>
                    <p className="mt-4 pt-4 border-t border-white/10">• Los Soundly Points adquiridos se añaden inmediatamente a tu cuenta tras la compra.</p>
                    <p>• Los Soundly Points son válidos de por vida y no expiran.</p>
                    <p>• Puedes usar los puntos para mejorar tu ranking en la comunidad y desbloquear recompensas especiales.</p>
                </div>
            </div>
        </div>
    );
});
const parseSyncedLyrics = (lrcString) => {
  if (!lrcString) return [];
  const lines = lrcString.split('\n');
  const result = [];
  const timeRegex = /\[(\d{2}):(\d{2})\.(\d{2,3})\]/;

  lines.forEach(line => {
    const match = line.match(timeRegex);
    if (match) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseInt(match[2], 10);
      const milliseconds = parseInt(match[3], 10);
      const time = minutes * 60 + seconds + (milliseconds / 100);
      const text = line.replace(timeRegex, '').trim();
      if (text) result.push({ time, text });
    }
  });
  return result;
};
// --- FUNCIÓN DE LIMPIEZA DE TÍTULOS (Añadir antes de AppContent) ---
const cleanTrackInfo = (title, channelName) => {
    if (!title) return { artist: '', song: '' };

    // 1. Limpieza inicial del título (Quitar paréntesis, corchetes, ft., official video, etc.)
    let cleanTitle = title
        .replace(/\(.*?\)/g, '')           // Quita contenido entre paréntesis
        .replace(/\[.*?\]/g, '')           // Quita contenido entre corchetes
        .replace(/official\s*video/gi, '') // Quita "Official Video"
        .replace(/official\s*audio/gi, '') // Quita "Official Audio"
        .replace(/music\s*video/gi, '')    // Quita "Music Video"
        .replace(/lyrics/gi, '')           // Quita "Lyrics"
        .replace(/lyric\s*video/gi, '')    // Quita "Lyric Video"
        .replace(/hq/gi, '')               // Quita "HQ"
        .replace(/4k/gi, '')               // Quita "4k"
        .replace(/hd/gi, '')               // Quita "hd"
        // Quitar colaboraciones (ft. feat. etc) para simplificar la búsqueda
        .replace(/ft\..*/i, '')        
        .replace(/feat\..*/i, '')
        .replace(/featuring.*/i, '')
        .trim();

    let artist = '';
    let song = cleanTitle;

    // 2. Estrategia A: Si el título tiene guión (ej: "Linkin Park - Numb")
    if (cleanTitle.includes('-')) {
        const parts = cleanTitle.split('-');
        artist = parts[0].trim();
        song = parts.slice(1).join('-').trim(); // Une el resto por si hay más guiones
    } else {
        // 3. Estrategia B: Si no hay guión, usamos el nombre del canal como Artista
        // Limpiamos sufijos comunes de canales de música
        if (channelName) {
            artist = channelName
                .replace(/ - Topic/gi, '')
                .replace(/VEVO/gi, '')
                .replace(/Official/gi, '')
                .trim();
        }
    }

    return { artist, song };
};
function AppContent() {
  const { theme } = useTheme();
  
  const [sessionLoading, setSessionLoading] = useState(true);
  const [session, setSession] = useState(null);
  const [view, setView] = useState('home'); 
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState(null);
  const [searchResults, setSearchResults] = useState([]);
  const [currentSong, setCurrentSong] = useState(null);
  const [syncedLyrics, setSyncedLyrics] = useState(null); 
  
  // Estados para Lyrics
  const [lyricsStatus, setLyricsStatus] = useState('idle'); 
  const [showLyrics, setShowLyrics] = useState(false);
  const [lyricsText, setLyricsText] = useState('');
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsError, setLyricsError] = useState(null);

  // --- ESTADO PARA COMPARTIR ---
  const [showShareModal, setShowShareModal] = useState(false);

  const [isQueuePersistent, setIsQueuePersistent] = useState(() => { 
    try { 
      const stored = localStorage.getItem('isQueuePersistent'); 
      return stored ? JSON.parse(stored) : false; 
    } catch { return false; } 
  });
  
  const [queue, setQueue] = useState(() => {
    try {
      if (isQueuePersistent) {
        const storedQueue = localStorage.getItem('musicQueue');
        return storedQueue ? JSON.parse(storedQueue) : [];
      }
      return [];
    } catch { return []; }
  });
  
  const [originalQueue, setOriginalQueue] = useState([]); 
  const [isPlaying, setIsPlaying] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [volume, setVolume] = useState(50);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const internalPlayerRef = useRef(null);
  
  const [playlists, setPlaylists] = useState([]);
  const [myGroups, setMyGroups] = useState([]); 
  
  const [selectedPlaylist, setSelectedPlaylist] = useState(null);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [communitySelectedUser, setCommunitySelectedUser] = useState(null);
  
  const [userStats, setUserStats] = useState({ 
      total_minutes: 0, 
      username: '', 
      avatar_url: null, 
      biography: '', 
      membership_type: 'basic', 
      pro_expires_at: null,
      soundly_points: 0,       
      streak_days: 0,          
      ads_watched_today: 0,    
      privacy_public_stats: true,
  });

  const [history, setHistory] = useState([]);
  const [topSongs, setTopSongs] = useState([]); 
  const selectedPlaylistRef = useRef(selectedPlaylist);

  const isProUser = userStats.membership_type === 'pro' && new Date(userStats.pro_expires_at) > new Date();
  const getDaysRemaining = () => {
      if (!isProUser || !userStats.pro_expires_at) return 0;
      const now = new Date();
      const expires = new Date(userStats.pro_expires_at);
      const diffTime = Math.abs(expires - now);
      return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };
  const daysRemaining = getDaysRemaining();

  useEffect(() => { selectedPlaylistRef.current = selectedPlaylist; }, [selectedPlaylist]);
  
  useEffect(() => {
    if (isQueuePersistent) {
      try {
        const storedQueue = localStorage.getItem('musicQueue');
        if (storedQueue && JSON.parse(storedQueue).length > 0 && queue.length === 0) {
          setQueue(JSON.parse(storedQueue));
        }
      } catch (e) { console.error(e); }
    }
  }, [isQueuePersistent]);
  
  useEffect(() => { 
    localStorage.setItem('isQueuePersistent', JSON.stringify(isQueuePersistent)); 
    if (isQueuePersistent && queue.length > 0) { 
      localStorage.setItem('musicQueue', JSON.stringify(queue)); 
    } else if (!isQueuePersistent) { 
      localStorage.removeItem('musicQueue'); 
    } 
  }, [isQueuePersistent, queue]);
  
  const closeToast = useCallback(() => setToast(null), []);
  
  const fetchHistoryOnly = useCallback(async (userId) => {
    const { data: allHistory } = await supabase.from('listening_history').select('*').eq('user_id', userId).order('played_at', { ascending: false });
    if (allHistory) {
        const uniqueRecent = []; const seenIds = new Set();
        for (const item of allHistory) { if (!seenIds.has(item.video_id)) { uniqueRecent.push(item); seenIds.add(item.video_id); } }
        setHistory(uniqueRecent.slice(0, 10)); 
        const oneMonthAgo = new Date(); oneMonthAgo.setDate(oneMonthAgo.getDate() - 30);
        const recentListens = allHistory.filter(h => new Date(h.played_at) > oneMonthAgo);
        const frequency = {}; recentListens.forEach(song => { if (!frequency[song.video_id]) frequency[song.video_id] = { ...song, count: 0 }; frequency[song.video_id].count++; });
        setTopSongs(Object.values(frequency).sort((a, b) => b.count - a.count).slice(0, 5));
    }
  }, [setHistory, setTopSongs]);

  const fetchData = useCallback(async (userId) => {
    const { data: pl } = await supabase.from('playlists').select('*, songs:playlist_songs(*)').eq('user_id', userId).order('created_at', { ascending: false });
    if (pl) { 
        setPlaylists(pl); 
        const currentSelected = selectedPlaylistRef.current; 
        if (currentSelected) { 
            const updated = pl.find(p => p.id === currentSelected.id); 
            if (updated) setSelectedPlaylist(updated); 
        } 
    }
    const { data: groupData } = await supabase.from('group_members').select('group_id, groups(*)').eq('user_id', userId);
    if(groupData) setMyGroups(groupData.map(d => d.groups));

    const { data: stats } = await supabase.from('profiles').select('*').eq('id', userId).single(); 
    if (stats) setUserStats(stats);
    
    fetchHistoryOnly(userId);
  }, [setPlaylists, setSelectedPlaylist, setUserStats, fetchHistoryOnly, setMyGroups]);

  useEffect(() => { 
    supabase.auth.getSession().then(({ data: { session } }) => { 
        setSession(session); 
        if (session) fetchData(session.user.id); 
        setSessionLoading(false);
    }); 
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { 
        setSession(session); 
        if (session) fetchData(session.user.id);
        setSessionLoading(false);
    }); 
    return () => subscription.unsubscribe(); 
  }, [fetchData]);
  
  useEffect(() => { 
    const interval = setInterval(async () => { 
      if (isPlaying && session && currentSong) { 
        await supabase.rpc('increment_minutes', { user_id: session.user.id, amount: 1 }); 
        setUserStats(prev => ({ ...prev, total_minutes: (prev.total_minutes || 0) + 1 })); 
        if (currentSong.group_id) {
            try {
                const { data: memberData } = await supabase.from('group_members').select('minutes_listened').eq('group_id', currentSong.group_id).eq('user_id', session.user.id).single();
                if (memberData) await supabase.from('group_members').update({ minutes_listened: (memberData.minutes_listened || 0) + 1 }).eq('group_id', currentSong.group_id).eq('user_id', session.user.id);
            } catch (error) { console.error(error); }
        }
      } 
    }, 60000); 
    return () => clearInterval(interval); 
  }, [isPlaying, session, currentSong]); 

  useEffect(() => { const interval = setInterval(() => { if (internalPlayerRef.current && isPlaying) { try { setCurrentTime(internalPlayerRef.current.getCurrentTime()); } catch {} } }, 1000); return () => clearInterval(interval); }, [isPlaying]);
  useEffect(() => { if (internalPlayerRef.current?.setVolume) internalPlayerRef.current.setVolume(volume); }, [volume]);

  // Reseteo de Lyrics al cambiar canción
  useEffect(() => {
    if (currentSong?.videoId || currentSong?.video_id) {
        setLyricsStatus('idle');
        setLyricsText('');
        setSyncedLyrics(null);
        setLyricsError(null);
    }
  }, [currentSong?.videoId, currentSong?.video_id]);

  const handleLyricsInteraction = useCallback(async (e) => {
    if (e) e.stopPropagation();
    if (lyricsStatus === 'error') { setToast("Letra no disponible"); return; }
    if (lyricsStatus === 'success' || lyricsStatus === 'loading') { setShowLyrics(true); return; }

    if (lyricsStatus === 'idle') {
        setShowLyrics(true); setLyricsStatus('loading'); setLyricsLoading(true); setLyricsError(null);
        try {
            const { artist, song } = cleanTrackInfo(currentSong.title, currentSong.channel);
            let foundData = null;
            if (artist && song) {
                try {
                    const params = new URLSearchParams({ artist_name: artist, track_name: song });
                    const res = await fetch(`https://lrclib.net/api/get?${params}`);
                    if (res.ok) foundData = await res.json();
                } catch (e) {}
            }
            if (!foundData) {
                const q = `${artist} ${song}`.trim() || currentSong.title;
                const searchRes = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`);
                if (searchRes.ok) {
                    const searchData = await searchRes.json();
                    foundData = searchData.find(item => item.syncedLyrics) || searchData.find(item => item.plainLyrics);
                }
            }
            if (foundData) {
                setLyricsText(foundData.plainLyrics); setSyncedLyrics(foundData.syncedLyrics); setLyricsStatus('success');
            } else { throw new Error("Letra no encontrada"); }
        } catch (error) { setLyricsError("No pudimos encontrar la letra."); setLyricsStatus('error'); 
        } finally { setLyricsLoading(false); }
    }
  }, [lyricsStatus, currentSong]);

  const toggleShuffle = useCallback(() => {
    const newShuffleState = !isShuffle; setIsShuffle(newShuffleState);
    if (newShuffleState) {
        if (queue.length > 0) {
            setOriginalQueue([...queue]);
            const currentSongId = currentSong?.videoId || currentSong?.video_id;
            const otherSongs = queue.filter(s => (s.videoId || s.video_id) !== currentSongId);
            const shuffledOthers = [...otherSongs].sort(() => Math.random() - 0.5);
            setQueue(currentSong ? [currentSong, ...shuffledOthers] : shuffledOthers);
        }
    } else { if (originalQueue.length > 0) setQueue([...originalQueue]); }
  }, [isShuffle, queue, currentSong, originalQueue]);
  
  const playSong = useCallback(async (song, contextQueue = null) => {
    const standardSong = { ...song, videoId: song.videoId || song.video_id, video_id: song.video_id || song.videoId };
    setCurrentSong(standardSong); setIsPlaying(true);
    let newQueue = [];
    if (contextQueue && contextQueue.length > 0) {
        newQueue = contextQueue.map(s => ({ ...s, videoId: s.video_id || s.videoId, video_id: s.video_id || s.videoId }));
    } else {
        const existsInQueue = queue.find(s => (s.videoId || s.video_id) === standardSong.videoId);
        if (existsInQueue) newQueue = queue; else newQueue = [...queue, standardSong];
    }
    if (isShuffle && newQueue.length > 1) {
        setOriginalQueue(newQueue);
        const shuffled = [...newQueue].sort(() => Math.random() - 0.5);
        const filteredShuffle = shuffled.filter(s => (s.videoId || s.video_id) !== standardSong.videoId);
        setQueue([standardSong, ...filteredShuffle]);
    } else { setQueue(newQueue); if (isShuffle) setOriginalQueue(newQueue); }
    setHistory(prev => {
        const newHist = [standardSong, ...prev.filter(s => s.video_id !== standardSong.videoId && (s.videoId || s.video_id) !== standardSong.videoId)];
        return newHist.slice(0, 10);
    });
    if (session?.user?.id) {
        await supabase.from('listening_history').insert([{ user_id: session.user.id, video_id: standardSong.videoId, title: standardSong.title, channel: standardSong.channel, img: standardSong.img }]);
        if (view === 'profile') fetchHistoryOnly(session.user.id);
    }
  }, [isShuffle, queue, session, view, fetchHistoryOnly, supabase]); 

  const togglePlay = useCallback(() => { 
    if (!internalPlayerRef.current) return; 
    try { const state = internalPlayerRef.current.getPlayerState(); if (state === 1) { internalPlayerRef.current.pauseVideo(); setIsPlaying(false); } else { internalPlayerRef.current.playVideo(); setIsPlaying(true); } 
    } catch (error) { console.error(error); } 
  }, []);
  
  const addToQueue = useCallback((song) => {
    const songToAdd = { ...song, videoId: song.videoId || song.video_id, video_id: song.video_id || song.videoId };
    setQueue(prev => {
        let newQueue;
        if (currentSong) {
            const currentIdx = prev.findIndex(s => (s.videoId || s.video_id) === (currentSong.videoId || currentSong.video_id));
            if (currentIdx !== -1) newQueue = [ ...prev.slice(0, currentIdx + 1), songToAdd, ...prev.slice(currentIdx + 1) ]; else newQueue = [...prev, songToAdd];
        } else newQueue = [...prev, songToAdd];
        if (isQueuePersistent) localStorage.setItem('musicQueue', JSON.stringify(newQueue));
        return newQueue;
    });
    setToast("Añadida a la cola");
  }, [setQueue, setToast, isQueuePersistent, currentSong]);
  
  const handleNext = useCallback(() => {
    if (!queue.length || !currentSong) return;
    const currentIdx = queue.findIndex(s => (s.videoId || s.video_id) === (currentSong.videoId || currentSong.video_id));
    if (currentIdx !== -1 && currentIdx < queue.length - 1) {
        const nextSong = queue[currentIdx + 1];
        setCurrentSong(nextSong); setIsPlaying(true);
        setHistory(prev => { const newHist = [nextSong, ...prev.filter(s => s.video_id !== nextSong.videoId && s.video_id !== nextSong.video_id)]; return newHist.slice(0, 10); });
        if (session?.user?.id) supabase.from('listening_history').insert([{ user_id: session.user.id, video_id: nextSong.videoId || nextSong.video_id, title: nextSong.title, channel: nextSong.channel, img: nextSong.img }]);
    }
  }, [queue, currentSong, session, supabase]);
  
  const handlePrev = useCallback(() => {
    if (!queue.length || !currentSong) return;
    const currentIdx = queue.findIndex(s => (s.videoId || s.video_id) === (currentSong.videoId || currentSong.video_id));
    if (currentIdx > 0) {
        const prevSong = queue[currentIdx - 1];
        setCurrentSong(prevSong); setIsPlaying(true);
        setHistory(prev => { const newHist = [prevSong, ...prev.filter(s => s.video_id !== prevSong.videoId && s.video_id !== prevSong.video_id)]; return newHist.slice(0, 10); });
        if (session?.user?.id) supabase.from('listening_history').insert([{ user_id: session.user.id, video_id: prevSong.videoId || prevSong.video_id, title: prevSong.title, channel: prevSong.channel, img: prevSong.img }]);
    } else if (currentIdx === 0) internalPlayerRef.current?.seekTo(0);
  }, [queue, currentSong, session, supabase]);
  
  const createPlaylist = useCallback(async () => {
    const myPlaylists = playlists.filter(p => p.name !== 'Favoritos');
    if (!isProUser && myPlaylists.length >= 5) { alert("Límite alcanzado. Actualiza a PRO."); return; }
    const name = prompt("Nombre de la playlist:"); if (!name) return; 
    const { data } = await supabase.from('playlists').insert([{ user_id: session.user.id, name, is_public: true }]).select().single(); 
    if (data) { setPlaylists(prev => [ { ...data, songs: [] }, ...prev ]); setToast("Playlist creada"); } 
  }, [playlists, session, setPlaylists, setToast, isProUser]); 

  const addToPlaylist = useCallback(async (playlistId, song) => { 
    const targetPlaylist = playlists.find(p => p.id === playlistId); 
    if (targetPlaylist && targetPlaylist.songs.some(s => s.video_id === (song.videoId || song.video_id))) { if (!window.confirm("Ya está en la lista. ¿Añadir duplicado?")) return; } 
    const { error } = await supabase.from('playlist_songs').insert([{ playlist_id: playlistId, video_id: song.videoId || song.video_id, title: song.title, channel: song.channel, img: song.img, duration: "3:45" }]); 
    if (!error) { setToast(`Añadida a ${targetPlaylist?.name}`); fetchData(session.user.id); } else { alert("Error: " + error.message); } 
  }, [playlists, fetchData, session, setToast]);
  
  const toggleFavorite = useCallback(async (song) => { 
    let favPlaylist = playlists.find(p => p.name === 'Favoritos'); 
    if (!favPlaylist) { const { data } = await supabase.from('playlists').insert([{ user_id: session.user.id, name: 'Favoritos' }]).select().single(); if (data) { favPlaylist = { ...data, songs: [] }; setPlaylists(prev => [...prev, favPlaylist]); } } 
    if (!favPlaylist) return; 
    const songId = song.videoId || song.video_id; 
    const existingEntry = favPlaylist.songs.find(s => s.video_id === songId); 
    if (existingEntry) { await supabase.from('playlist_songs').delete().eq('id', existingEntry.id); setToast("Eliminada de Favoritos"); } 
    else { await supabase.from('playlist_songs').insert([{ playlist_id: favPlaylist.id, video_id: songId, title: song.title, channel: song.channel, img: song.img, duration: "3:45" }]); setToast("Añadida a Favoritos"); } 
    fetchData(session.user.id); 
  }, [playlists, supabase, setToast, fetchData, setPlaylists, session]);
  
  const searchSongs = useCallback(async (e, customQ = null, isLoadMore = false) => { 
    if (e) e.preventDefault(); const q = customQ || query; if (!q) return; 
    if(!isLoadMore) { setView('search'); setSearchResults([]); } 
    try { 
      const res = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=15&q=${encodeURIComponent(q)}&key=${YT_API_KEY}`); 
      const data = await res.json(); 
      const items = (data.items || []).map(i => ({ videoId: i.id.videoId, title: i.snippet.title, img: i.snippet.thumbnails.high.url, channel: i.snippet.channelTitle })); 
      setSearchResults(prev => isLoadMore ? [...prev, ...items] : items); 
    } catch (e) { console.error(e); } 
  }, [query, setView, setSearchResults]);

  if (sessionLoading) {
      return (
        <div className="h-screen bg-[#121212] flex items-center justify-center">
            <Loader className="animate-spin text-blue-500" size={48}/>
        </div>
      );
  }

  if(!session) return <AuthScreen supabase={supabase}/>;

  const NavItem = ({ active, icon: Icon, label, onClick }) => (
    <button onClick={onClick} className={`flex flex-col items-center justify-center gap-1 w-full p-2 transition-all ${active ? 'text-white' : 'text-gray-500 hover:text-gray-300'}`}>
      <div className={`p-1 rounded-xl transition-all ${active ? 'bg-white/10' : ''}`}>
        <Icon size={22} strokeWidth={active ? 2.5 : 2} className={active ? 'text-[#0a1f3a] fill-[#0a1f3a]/20' : ''}/>
      </div>
      <span className={`text-[10px] font-bold ${active ? 'text-white' : 'text-gray-500'}`}>{label}</span>
    </button>
  );

  return (
    <div className="h-screen bg-[#121212] text-white font-sans flex flex-col overflow-hidden">
        {toast && <Toast message={toast} onClose={closeToast} />}
        
        <div className="md:hidden fixed top-0 w-full z-40 bg-[#121212]/80 backdrop-blur-md border-b border-white/5 px-4 py-3 flex justify-between items-center">
            <div className="flex items-center gap-2" onClick={() => setView('home')}>
                <div className="bg-[#0a1f3a] p-1.5 rounded-lg"><ListMusic size={18} className="text-white"/></div>
                <span className="font-bold text-lg tracking-tight">Soundly</span>
                {isProUser && <span className="bg-gradient-to-r from-blue-600 to-purple-600 text-[9px] px-1.5 py-0.5 rounded text-white font-black tracking-widest uppercase">PRO</span>}
            </div>
            <div className="flex items-center gap-3">
               <button onClick={()=>setView('settings')} className="bg-white/5 p-2 rounded-full active:scale-95 transition"><Settings size={18} className="text-gray-300"/></button>
               <button onClick={()=>setView('profile')} className="relative"><img src={userStats.avatar_url || `https://ui-avatars.com/api/?name=${session.user.email}`} className="w-8 h-8 rounded-full border border-white/10 object-cover"/></button>
            </div>
        </div>

        <div className="flex-1 flex overflow-hidden pt-[60px] md:pt-0">
            {/* SIDEBAR */}
            <aside className="w-64 bg-black p-6 hidden md:flex flex-col gap-4 border-r border-[#282828] h-full overflow-hidden">
                <h1 className={`text-2xl font-bold text-[#0a1f3a] flex gap-2 items-center shrink-0`}>
                    <ListMusic/> Soundly 
                    <span className={`text-xs px-2 py-0.5 rounded self-center font-bold ${isProUser ? 'text-white bg-gradient-to-r from-[#0a1f3a] to-blue-600' : 'text-white bg-gray-600'}`}>
                        {isProUser ? 'PRO' : 'GRATIS'}
                    </span>
                </h1>
                
                <div className="flex-1 overflow-y-auto custom-scrollbar -mx-2 px-2 space-y-6">
                    <nav className="space-y-2 mt-4">
                        <button onClick={()=>setView('home')} className={`w-full flex gap-3 items-center font-bold ${view==='home'?`text-white bg-white/10 p-2 rounded`:'text-gray-400 hover:text-white p-2 rounded'}`}><Home size={20}/> Inicio</button>
                        <button onClick={()=>setView('search')} className={`w-full flex gap-3 items-center font-bold ${view==='search'?`text-white bg-white/10 p-2 rounded`:'text-gray-400 hover:text-white p-2 rounded'}`}><Search size={20}/> Buscar</button>
                        <button onClick={()=>setView('library')} className={`w-full flex gap-3 items-center font-bold ${view==='library'?`text-white bg-white/10 p-2 rounded`:'text-gray-400 hover:text-white p-2 rounded'}`}><Library size={20}/> Biblioteca</button>
                        <button onClick={()=>setView('community')} className={`w-full flex gap-3 items-center font-bold ${view==='community'?`text-white bg-white/10 p-2 rounded`:'text-gray-400 hover:text-white p-2 rounded'}`}><Users size={20}/> Comunidad</button>
                        <button onClick={()=>setView('membership')} className={`w-full flex gap-3 items-center font-bold ${view==='membership'?`text-white bg-white/10 p-2 rounded`:'text-gray-400 hover:text-white p-2 rounded'}`}><Crown size={20}/> Membresía</button>
                    </nav>

                    <div className="pt-4 border-t border-white/10">
                        <div className="flex items-center justify-between mb-2 px-2">
                            <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest">Tu Biblioteca</h3>
                            <button onClick={createPlaylist} className="text-gray-400 hover:text-white transition-colors"><Plus size={18}/></button>
                        </div>
                        <div className="space-y-1">
                            <button onClick={()=>{ const fav = playlists.find(p=>p.name==='Favoritos'); if(fav) { setSelectedPlaylist(fav); setView('playlist-view'); } }} className={`w-full flex gap-3 items-center font-medium text-sm p-2 rounded hover:bg-white/5 ${selectedPlaylist?.name==='Favoritos' && view==='playlist-view' ? 'text-white bg-white/5' : 'text-gray-400 hover:text-white'}`}>
                                <div className="bg-gradient-to-br from-indigo-500 to-purple-600 w-6 h-6 rounded flex items-center justify-center"><Heart size={12} fill="white" className="text-white"/></div> Favoritos
                            </button>
                            {playlists.filter(p=>p.name!=='Favoritos').map((p) => (
                                <button key={p.id} onClick={()=>{ setSelectedPlaylist(p); setView('playlist-view'); }} className={`w-full flex gap-3 items-center font-medium text-sm p-2 rounded hover:bg-white/5 truncate ${selectedPlaylist?.id===p.id && view==='playlist-view' ? 'text-white bg-white/5' : 'text-gray-400 hover:text-white'}`}>
                                    <ListMusic size={16} className="shrink-0"/><span className="truncate">{p.name}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                    
                    <div className="pt-4 border-t border-white/10">
                        <div className="flex items-center justify-between mb-2 px-2">
                            <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest">Tus Grupos</h3>
                            <button onClick={()=>setView('community')} className="text-gray-400 hover:text-white transition-colors"><Search size={14}/></button>
                        </div>
                        <div className="space-y-1">
                            {myGroups.length > 0 ? myGroups.map((g) => (
                                <button key={g.id} onClick={()=>{ setSelectedGroup(g); setView('group-detail'); }} className={`w-full flex gap-3 items-center font-medium text-sm p-2 rounded hover:bg-white/5 truncate ${selectedGroup?.id===g.id && view==='group-detail' ? 'text-white bg-white/5' : 'text-gray-400 hover:text-white'}`}>
                                    <img src={g.avatar_url || "https://via.placeholder.com/30"} className="w-6 h-6 rounded bg-gray-800 object-cover shrink-0"/><span className="truncate">{g.name}</span>
                                </button>
                            )) : <div onClick={()=>setView('community')} className="text-xs text-gray-500 px-2 py-1 cursor-pointer hover:text-gray-300">No tienes grupos. ¡Únete a uno!</div>}
                        </div>
                    </div>
                </div>

                <div className="mt-auto border-t border-[#282828] pt-4 shrink-0 flex flex-col gap-2">
                     <div onClick={()=>setView('profile')} className={`flex items-center gap-3 cursor-pointer hover:bg-[#282828] p-2 rounded ${view==='profile'?'bg-[#282828]':''}`}>
                        <img src={userStats.avatar_url || `https://ui-avatars.com/api/?name=${session.user.email}`} className="w-8 h-8 rounded-full object-cover"/>
                        <div className="flex flex-col overflow-hidden"><span className="font-bold text-sm truncate">{userStats.username}</span><span className="text-[10px] text-gray-500 uppercase font-bold">{isProUser ? 'Cuenta PRO' : 'Cuenta Basic'}</span></div>
                    </div>
                     <button onClick={()=>setView('settings')} className={`flex items-center gap-3 px-2 py-2 rounded font-bold transition-colors ${view==='settings' ? 'text-white bg-white/10' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                        <Settings size={20}/><span>Configuración</span>
                     </button>
                </div>
            </aside>

            {/* MAIN */}
            <main className="flex-1 bg-transparent overflow-y-auto p-4 md:p-8 pb-32 md:pb-8 scroll-smooth">
                {view === 'home' && (
                    <div className="animate-in fade-in duration-500">
                        <h1 className="text-2xl md:text-3xl font-bold mb-6">{new Date().getHours()<12?'Buenos días':new Date().getHours()<20?'Buenas tardes':'Buenas noches'}</h1>
                        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4 mb-8">
                            {playlists.slice(0,6).map((p, index)=>{
                                const isFav = p.name === 'Favoritos';
                                const realIndex = playlists.filter(pl => pl.name !== 'Favoritos').findIndex(pl => pl.id === p.id);
                                const isLocked = !isProUser && !isFav && realIndex >= 5;
                                return (
                                <div key={p.id} onClick={()=>{ if(!isLocked) { setSelectedPlaylist(p); setView('playlist-view') } }} className={`bg-[#2a2a2a]/40 backdrop-blur-sm rounded-lg flex items-center gap-3 overflow-hidden group border border-white/5 active:scale-95 transition-transform ${isLocked ? 'opacity-50' : 'cursor-pointer'}`}>
                                    <div className={`w-14 h-14 md:w-20 md:h-20 bg-gradient-to-br from-[#0a1f3a] to-blue-900 flex items-center justify-center relative shrink-0`}>
                                        {p.cover_url ? <img src={p.cover_url} className="w-full h-full object-cover"/> : <ListMusic size={20} className="text-white/50"/>}
                                    </div>
                                    <span className="font-bold text-xs md:text-sm truncate pr-2 flex-1">{p.name}</span>
                                </div>
                            )})}
                        </div>
                        <h2 className="text-lg md:text-2xl font-bold mb-4 flex items-center gap-2"><Clock size={18}/> Recientes</h2>
                        <div className="flex md:grid md:grid-cols-5 gap-4 overflow-x-auto pb-4 md:pb-0 snap-x">
                            {history.slice(0,5).map((item,i) => (
                                <div key={i} onClick={()=>playSong(item)} className="min-w-[140px] md:min-w-0 bg-[#181818] p-3 rounded-xl cursor-pointer snap-start active:scale-95 transition-transform">
                                    <img src={item.img} className="w-full aspect-square object-cover rounded-lg mb-3 shadow-lg"/>
                                    <h3 className="font-bold truncate mb-1 text-white text-xs">{item.title}</h3>
                                    <p className="text-[10px] text-gray-400 truncate">{item.channel}</p>
                                </div>
                            ))}
                        </div>
                        <h2 className="text-lg md:text-2xl font-bold mb-4 mt-8 flex items-center gap-2"><TrendingUp size={18}/> Canciones más escuchadas</h2>
                        {topSongs && topSongs.length > 0 ? (
                            <div className="flex md:grid md:grid-cols-5 gap-4 overflow-x-auto pb-4 md:pb-0 snap-x">
                                {topSongs.slice(0,5).map((item, i) => (
                                    <div key={i} onClick={()=>playSong(item)} className="min-w-[140px] md:min-w-0 bg-[#181818] p-3 rounded-xl cursor-pointer snap-start active:scale-95 transition-transform group">
                                        <div className="relative"><img src={item.img} className="w-full aspect-square object-cover rounded-lg mb-3 shadow-lg"/><div className="absolute top-2 left-2 bg-[#0a1f3a] w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shadow-md">#{i+1}</div></div>
                                        <h3 className="font-bold truncate mb-1 text-white text-xs">{item.title}</h3>
                                        <p className="text-[10px] text-gray-400 truncate">{item.channel}</p>
                                        <p className="text-[10px] text-[#0a1f3a] font-bold mt-1">{item.count} reproducciones</p>
                                    </div>
                                ))}
                            </div>
                        ) : <div className="p-8 text-center bg-[#181818] rounded-xl border border-white/5"><p className="text-gray-500 text-sm">Escucha más música para generar tu top.</p></div>}
                    </div>
                )}
                
                {view === 'library' && <LibraryView playlists={playlists} setSelectedPlaylist={setSelectedPlaylist} setView={setView} isProUser={isProUser} session={session} supabase={supabase} fetchData={fetchData} setToast={setToast}/>}
                {view === 'membership' && <MembershipView setToast={setToast} isProUser={isProUser} daysRemaining={daysRemaining} supabase={supabase} session={session} fetchData={fetchData} userStats={userStats} setView={setView}/>}
                {view === 'community' && <CommunityView session={session} supabase={supabase} setView={setView} setCommunitySelectedUser={setCommunitySelectedUser} setToast={setToast} userStats={userStats} fetchData={fetchData} playSong={playSong} addToQueue={addToQueue}/>}
                {view === 'community-profile' && communitySelectedUser && <CommunityUserProfile user={communitySelectedUser} session={session} supabase={supabase} setToast={setToast} onBack={() => setView('community')} playSong={playSong} addToQueue={addToQueue} setView={setView} setCommunitySelectedUser={setCommunitySelectedUser}/>}
                {view === 'store' && <StoreView />}
                {view === 'profile' && <ProfileView userStats={userStats} playlists={playlists} history={history} playSong={playSong} setSelectedPlaylist={setSelectedPlaylist} setView={setView} session={session} topSongs={topSongs} addToQueue={addToQueue} toggleFavorite={toggleFavorite} addToPlaylist={addToPlaylist} searchSongs={searchSongs} currentSong={currentSong} isPlaying={isPlaying} fetchHistoryOnly={fetchHistoryOnly} supabase={supabase} isProUser={isProUser} setCommunitySelectedUser={setCommunitySelectedUser}/>}
                {view === 'playlist-view' && selectedPlaylist && <PlaylistView selectedPlaylist={selectedPlaylist} session={session} supabase={supabase} fetchData={fetchData} playSong={playSong} togglePlay={togglePlay} currentSong={currentSong} isPlaying={isPlaying} toggleShuffle={toggleShuffle} isShuffle={isShuffle} searchSongs={searchSongs} addToQueue={addToQueue} toggleFavorite={toggleFavorite} addToPlaylist={addToPlaylist} playlists={playlists} setSelectedPlaylist={setSelectedPlaylist} isProUser={isProUser} setView={setView} setToast={setToast}/>}
                {view === 'group-detail' && selectedGroup && <GroupDetailView group={selectedGroup} session={session} supabase={supabase} onBack={()=>setView('community')} userStats={userStats} fetchData={fetchData} playSong={playSong} addToQueue={addToQueue} setToast={setToast} />}
                {view === 'settings' && <SettingsView userStats={userStats} session={session} supabase={supabase} fetchData={fetchData} setToast={setToast} isQueuePersistent={isQueuePersistent} setIsQueuePersistent={setIsQueuePersistent}/>}
                {view === 'search' && (
                    <div className="pb-20">
                        <form onSubmit={(e)=>searchSongs(e)} className="relative mb-6 sticky top-0 z-10 bg-[#121212] py-2">
                            <Search className="absolute left-3 top-5 text-gray-400"/>
                            <input autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder="Artistas, canciones o podcasts" className="w-full bg-[#2a2a2a] rounded-xl py-3 pl-10 text-white outline-none focus:ring-1 focus:ring-[#0a1f3a]"/>
                        </form>
                        <div className="space-y-1">
                            {searchResults.map((s, i) => <SearchResultItem key={i} song={s} playSong={playSong} addToQueue={addToQueue} toggleFavorite={toggleFavorite} addToPlaylist={addToPlaylist} playlists={playlists} isProUser={isProUser}/>)}
                        </div>
                        {searchResults.length === 0 && query && <div className="text-center text-gray-500 mt-10"><p>No se encontraron resultados.</p></div>}
                    </div>
                )}
            </main>

            {/* SIDEBAR COLA DESKTOP */}
            <aside className="w-80 bg-[#121212] border-l border-[#282828] hidden xl:block overflow-y-auto">
                <QueueSidebar 
                    queue={queue} currentSong={currentSong} isPlaying={isPlaying} playSong={playSong} currentTime={currentTime} duration={duration}
                    onSeek={(time) => internalPlayerRef.current?.seekTo(time)} togglePlay={togglePlay} handleNext={handleNext} handlePrev={handlePrev}
                    toggleShuffle={toggleShuffle} isShuffle={isShuffle} toggleFavorite={() => currentSong && toggleFavorite(currentSong)}
                    addToPlaylist={() => setToast("Función añadir a playlist desde player")}
                    isFavorite={currentSong && playlists.find(p => p.name === 'Favoritos')?.songs?.some(s => s.video_id === (currentSong.videoId || currentSong.video_id))}
                />
            </aside>

            {/* SIDEBAR COLA MÓVIL */}
            <div id="mobile-queue-sidebar" className="fixed inset-0 z-[60] transform translate-x-full transition-transform duration-300 md:hidden flex flex-col bg-[#121212]">
                <div className="p-4 border-b border-white/10 flex justify-between items-center bg-[#121212]">
                    <h2 className="text-xl font-bold flex items-center gap-2"><ListMusic/> Cola de reproducción</h2>
                    <button onClick={() => document.getElementById('mobile-queue-sidebar').classList.add('translate-x-full')} className="p-2 bg-white/10 rounded-full"><X size={20}/></button>
                </div>
                <div className="flex-1 overflow-y-auto p-4">
                     <QueueSidebar 
                        queue={queue} currentSong={currentSong} isPlaying={isPlaying} playSong={playSong} currentTime={currentTime} duration={duration}
                        onSeek={(time) => internalPlayerRef.current?.seekTo(time)} togglePlay={togglePlay} handleNext={handleNext} handlePrev={handlePrev}
                        toggleShuffle={toggleShuffle} isShuffle={isShuffle} toggleFavorite={() => currentSong && toggleFavorite(currentSong)}
                        addToPlaylist={() => setToast("Función añadir a playlist desde player")}
                        isFavorite={currentSong && playlists.find(p => p.name === 'Favoritos')?.songs?.some(s => s.video_id === (currentSong.videoId || currentSong.video_id))}
                    />
                </div>
            </div>
        </div>

       {/* MINI-PLAYER MÓVIL */}
        {currentSong && (
            <div className="md:hidden fixed bottom-[65px] left-2 right-2 z-40">
                <div className="bg-[#181818]/90 backdrop-blur-xl rounded-2xl shadow-2xl p-2 pr-3 flex items-center gap-3 border border-white/10 relative overflow-hidden" onClick={() => document.getElementById('mobile-queue-sidebar').classList.remove('translate-x-full')}>
                    <div className="absolute bottom-0 left-0 h-[3px] bg-gradient-to-r from-blue-500 to-purple-500 z-10" style={{ width: `${(currentTime/duration)*100}%` }}></div>
                    <img src={currentSong.img} className="w-12 h-12 rounded-xl object-cover shadow-md bg-black shrink-0"/>
                    <div className="flex-1 min-w-0 flex flex-col justify-center">
                        <div className="font-bold text-sm text-white truncate">{currentSong.title}</div>
                        <div className="text-xs text-gray-400 truncate font-medium">{currentSong.channel}</div>
                    </div>
                    <div className="flex items-center gap-1 z-20">
                         {/* --- BOTÓN COMPARTIR MÓVIL ACTIVADO --- */}
                         <button onClick={(e) => { e.stopPropagation(); setShowShareModal(true); }} className="p-2 text-gray-400 hover:text-white rounded-full">
                             <Share2 size={20} />
                         </button>
                         <button onClick={(e) => { e.stopPropagation(); handleLyricsInteraction(e); }} className={`p-2 rounded-full transition-all ${lyricsStatus === 'error' ? 'text-gray-600' : showLyrics ? 'text-blue-400' : 'text-gray-400'}`}><Mic2 size={20} /></button>
                         <button onClick={(e)=>{e.stopPropagation(); togglePlay()}} className="p-2 text-white bg-white/10 rounded-full mx-1">{isPlaying ? <Pause size={20} fill="white"/> : <Play size={20} fill="white"/>}</button>
                         <button onClick={(e)=>{e.stopPropagation(); handleNext()}} className="p-2 text-gray-400"><SkipForward size={22} fill="currentColor"/></button>
                    </div>
                </div>
            </div>
        )}

        {/* BOTTOM NAV */}
        <div className="md:hidden fixed bottom-0 w-full h-[60px] bg-[#121212]/95 backdrop-blur-lg border-t border-white/5 z-50 flex justify-between items-center px-2 pb-safe">
            <NavItem active={view === 'home'} icon={Home} label="Inicio" onClick={() => setView('home')} />
            <NavItem active={view === 'search'} icon={Search} label="Buscar" onClick={() => setView('search')} />
            <NavItem active={view === 'library'} icon={Library} label="Biblioteca" onClick={() => setView('library')} />
            <NavItem active={view === 'community'} icon={Users} label="Social" onClick={() => setView('community')} />
            <NavItem active={view === 'membership'} icon={Crown} label="Membresía" onClick={() => setView('membership')} />
        </div>

        {/* --- MODAL DE LYRICS --- */}
        {showLyrics && currentSong && (
            <LyricsOverlay 
                song={currentSong} onClose={() => setShowLyrics(false)} plainLyrics={lyricsText} syncedLyrics={syncedLyrics}   
                currentTime={currentTime} onSeek={(time) => internalPlayerRef.current?.seekTo(time)} loading={lyricsLoading} error={lyricsError}
            />
        )}

        {/* --- NUEVO MODAL DE COMPARTIR --- */}
        {showShareModal && currentSong && (
            <ShareModal 
                song={currentSong} 
                isOpen={showShareModal}
                onClose={() => setShowShareModal(false)} 
            />
        )}

        {/* FOOTER PLAYER DESKTOP */}
        <footer className="h-24 bg-[#181818] px-4 hidden md:flex flex-row justify-between items-center z-50 border-t border-[#282828]">
            <div className="w-1/3 flex gap-3 items-center">
                {currentSong && (
                    <><img src={currentSong.img} className="w-14 h-14 rounded shadow"/><div className="truncate flex-1"><div className={`font-bold text-sm truncate text-[#0a1f3a]`}>{currentSong.title}</div><div className="text-xs text-gray-400 truncate">{currentSong.channel}</div></div></>
                )}
            </div>
            <div className="w-1/3 flex flex-col items-center gap-2">
                <div className="flex gap-4 items-center">
                    <button onClick={toggleShuffle} className={`${isShuffle ? 'text-[#0a1f3a]' : 'text-gray-400'} hover:text-white`}><Shuffle size={18}/></button>
                    <SkipBack onClick={handlePrev} className="cursor-pointer hover:text-white text-gray-400"/>
                    <button onClick={togglePlay} className="bg-white p-2 rounded-full text-black hover:scale-105 transition">{isPlaying ? <Pause size={20} fill="black"/> : <Play size={20} fill="black"/>}</button>
                    <SkipForward onClick={handleNext} className="cursor-pointer hover:text-white text-gray-400"/>
                </div>
                <div className="flex gap-2 text-xs text-gray-400 w-full items-center px-2">
                    <span className="font-mono text-xs">{Math.floor(currentTime/60)}:{String(Math.floor(currentTime%60)).padStart(2,'0')}</span>
                    <input type="range" min="0" max={duration} value={currentTime} onChange={e=>internalPlayerRef.current?.seekTo(Number(e.target.value))} className="flex-1 h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer" style={{accentColor: '#0a1f3a'}}/>
                    <span className="font-mono text-xs">{Math.floor(duration/60)}:{String(Math.floor(duration%60)).padStart(2,'0')}</span>
                </div>
            </div>
            <div className="w-1/3 flex justify-end gap-2 items-center">
                {/* --- BOTÓN COMPARTIR DESKTOP ACTIVADO --- */}
                {currentSong && (
                    <button onClick={() => setShowShareModal(true)} className="p-2 text-gray-400 hover:text-white hover:bg-white/10 rounded-full transition-all active:scale-95" title="Compartir Historia">
                        <Share2 size={20} />
                    </button>
                )}
                <div className="w-[1px] h-6 bg-white/10 mx-2"></div>
                
                <button onClick={(e) => handleLyricsInteraction(e)} disabled={lyricsStatus === 'loading'} className={`p-2 rounded-full transition-all active:scale-95 group relative ${lyricsStatus === 'error' ? 'text-gray-600 cursor-default' : ''} ${lyricsStatus === 'success' || showLyrics ? 'text-[#0a1f3a] bg-white shadow-lg shadow-white/20' : ''} ${lyricsStatus === 'idle' ? 'text-gray-400 hover:text-white hover:bg-white/10' : ''}`}>
                    <Mic2 size={20} />
                </button>
                <div className="w-[1px] h-6 bg-white/10 mx-2"></div>
                <Volume2 size={18} className="text-gray-400"/>
                <input type="range" min="0" max="100" value={volume} onChange={e=>setVolume(Number(e.target.value))} className="w-24 h-1 bg-gray-600 rounded-lg appearance-none" style={{accentColor: '#0a1f3a'}}/>
            </div>
        </footer>
        
        <div className="hidden"><YouTube videoId={currentSong?.videoId} opts={PLAYER_OPTS} onReady={e=>{internalPlayerRef.current=e.target; e.target.setVolume(volume)}} onStateChange={e=>{if(e.data===1){setIsPlaying(true); setDuration(e.target.getDuration())} if(e.data===2)setIsPlaying(false); if(e.data===0)handleNext()}}/></div>
    </div>
  );
}
// Wrapper para el contexto
export default function App() {
    return (
        <ThemeContext.Provider value={{ theme: SOUNDLY_THEME, setTheme: () => {} }}>
            <AppContent />
        </ThemeContext.Provider>
    );
}