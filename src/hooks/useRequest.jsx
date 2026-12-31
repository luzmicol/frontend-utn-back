import { useCallback, useEffect, useRef, useState } from "react";


/* 
Este hook nos va a permitir manejar mediante estados la respuesta del servidor
*/

function useRequest (){
    const [loading, setLoading] = useState(false)
    const [response, setResponse] = useState(null)
    const [error, setError] = useState(null)
    /*
    Codigo opcional del error del backend (RESET_TOKEN_EXPIRED, TOO_MANY_REQUESTS, etc).
    Se devuelve aparte de `error` (que sigue siendo un string) para que las
    pantallas que ya lo usan no se vean afectadas.
    */
    const [errorCode, setErrorCode] = useState(null)
    const mountedRef = useRef(true)
    const requestSeqRef = useRef(0)

    useEffect(() => {
        mountedRef.current = true
        return () => {
            mountedRef.current = false
        }
    }, [])

    const sendRequest = useCallback(async (requestFn) => {
        const currentSeq = ++requestSeqRef.current
        try{
            setLoading(true)
            const response = await requestFn()
            if (!mountedRef.current || currentSeq !== requestSeqRef.current) return
            setResponse(response)
            setError(null)
            setErrorCode(null)
        }
        catch(error){
            if (!mountedRef.current || currentSeq !== requestSeqRef.current) return
            setResponse(null)
            setError(error?.message || 'Ocurrio un error inesperado')
            setErrorCode(error?.code ?? null)
        }
        finally{
            if (mountedRef.current && currentSeq === requestSeqRef.current) {
                setLoading(false)
            }
        }
    }, [])

    return {
        loading,
        response,
        error,
        errorCode,
        sendRequest
    }
}

export default useRequest