// ============================================================
// ==================== 1. LEXER =============================
// Compañera 1: Lexer

const PALABRAS_CLAVE = new Set([
    "let", "const", "function", "return",
    "if", "else", "while",
    "true", "false"
]);

const TipoToken = {
    PALABRA_CLAVE: "PALABRA_CLAVE",
    IDENTIFICADOR: "IDENTIFICADOR",
    NUMERO: "NUMERO",
    STRING: "STRING",
    OPERADOR: "OPERADOR",
    SIMBOLO: "SIMBOLO",
    EOF: "EOF"
};

const especificacionTokens = [
    [/^[ \t\r]+/, null],
    [/^\n/, "SALTO_LINEA"],
    [/^\/\/.*/, null],
    [/^\/\*[\s\S]*?\*\//, null],

    [/^\d+\.\d+/, TipoToken.NUMERO],
    [/^\d+/, TipoToken.NUMERO],

    [/^"([^"\\]|\\.)*"/, TipoToken.STRING],
    [/^'([^'\\]|\\.)*'/, TipoToken.STRING],

    [/^[a-zA-Z_][a-zA-Z0-9_]*/, "IDENT_O_PALABRA_CLAVE"],

    [/^==/, TipoToken.OPERADOR],
    [/^!=/, TipoToken.OPERADOR],
    [/^<=/, TipoToken.OPERADOR],
    [/^>=/, TipoToken.OPERADOR],
    [/^&&/, TipoToken.OPERADOR],
    [/^\|\|/, TipoToken.OPERADOR],
    [/^[+\-*/%=<>!]/, TipoToken.OPERADOR],

    [/^[(){};,.]/, TipoToken.SIMBOLO],
];

class ErrorLexico extends Error {
    constructor(mensaje, linea, columna) {
        super(mensaje);
        this.nombre = "ErrorLexico";
        this.linea = linea;
        this.columna = columna;
    }
}

class Lexer {
    constructor(codigoFuente) {
        this.codigo = codigoFuente;
        this.posicion = 0;
        this.linea = 1;
        this.columna = 1;
    }

    quedaCodigo() {
        return this.posicion < this.codigo.length;
    }

    avanzar(texto) {
        for (const caracter of texto) {
            if (caracter === "\n") {
                this.linea++;
                this.columna = 1;
            } else {
                this.columna++;
            }
        }
        this.posicion += texto.length;
    }

    tokenizar() {
        const tokens = [];

        while (this.quedaCodigo()) {
            const resto = this.codigo.slice(this.posicion);
            let coincidencia = null;

            for (const [regex, tipo] of especificacionTokens) {
                const resultado = regex.exec(resto);
                if (resultado) {
                    coincidencia = { texto: resultado[0], tipo };
                    break;
                }
            }

            if (!coincidencia) {
                const caracter = resto[0];
                throw new ErrorLexico(
                    `Carácter no reconocido: '${caracter}'`,
                    this.linea,
                    this.columna
                );
            }

            const { texto, tipo } = coincidencia;
            const lineaInicio = this.linea;
            const columnaInicio = this.columna;

            this.avanzar(texto);

            if (tipo === null || tipo === "SALTO_LINEA") {
                continue;
            }

            let tipoFinal = tipo;
            if (tipo === "IDENT_O_PALABRA_CLAVE") {
                tipoFinal = PALABRAS_CLAVE.has(texto)
                    ? TipoToken.PALABRA_CLAVE
                    : TipoToken.IDENTIFICADOR;
            }

            tokens.push({
                tipo: tipoFinal,
                valor: texto,
                linea: lineaInicio,
                columna: columnaInicio
            });
        }

        tokens.push({ tipo: TipoToken.EOF, valor: null, linea: this.linea, columna: this.columna });
        return tokens;
    }
}


// ==================== 2. PARSER =============================
//Compañera Mery Vasquez : Paser


class ErrorSintactico extends Error {
    constructor(mensaje, linea, columna) {
        super(mensaje);
        this.nombre = "ErrorSintactico";
        this.linea = linea;
        this.columna = columna;
    }
}

class Parser {
    constructor(tokens) {
        this.tokens = tokens;
        this.pos = 0;
    }

    actual() {
        return this.tokens[this.pos];
    }

    avanzar() {
        const token = this.tokens[this.pos];
        this.pos++;
        return token;
    }

    esperar(tipo, valor = null) {
        const token = this.actual();
        const coincideTipo = token.tipo === tipo;
        const coincideValor = valor === null || token.valor === valor;

        if (!coincideTipo || !coincideValor) {
            const esperado = valor ? `'${valor}'` : tipo;
            throw new ErrorSintactico(
                `Se esperaba ${esperado} pero se encontró '${token.valor ?? "fin de archivo"}'`,
                token.linea,
                token.columna
            );
        }
        return this.avanzar();
    }

    coincide(tipo, valor = null) {
        const token = this.actual();
        return token.tipo === tipo && (valor === null || token.valor === valor);
    }

    parsearPrograma() {
        const sentencias = [];
        while (!this.coincide(TipoToken.EOF)) {
            sentencias.push(this.parsearSentencia());
        }
        return { tipo: "Programa", cuerpo: sentencias };
    }

    parsearSentencia() {
        if (this.coincide(TipoToken.PALABRA_CLAVE, "let") || this.coincide(TipoToken.PALABRA_CLAVE, "const")) {
            return this.parsearDeclaracion();
        }
        if (this.coincide(TipoToken.PALABRA_CLAVE, "if")) {
            return this.parsearSi();
        }
        if (this.coincide(TipoToken.PALABRA_CLAVE, "while")) {
            return this.parsearMientras();
        }
        if (this.coincide(TipoToken.PALABRA_CLAVE, "function")) {
            return this.parsearFuncion();
        }
        if (this.coincide(TipoToken.PALABRA_CLAVE, "return")) {
            return this.parsearRetorno();
        }
        if (this.coincide(TipoToken.IDENTIFICADOR, "console")) {
            return this.parsearConsoleLog();
        }
        if (this.coincide(TipoToken.IDENTIFICADOR)) {
            return this.parsearAsignacion();
        }

        const token = this.actual();
        throw new ErrorSintactico(
            `Sentencia inválida, token inesperado '${token.valor ?? "fin de archivo"}'`,
            token.linea,
            token.columna
        );
    }

    // ---------------- console.log(...) ----------------
    // Soportado como caso especial (no como acceso a propiedades genérico)
    // para poder "imprimir" resultados durante la ejecución.
    parsearConsoleLog() {
        const inicio = this.esperar(TipoToken.IDENTIFICADOR, "console");
        this.esperar(TipoToken.SIMBOLO, ".");
        this.esperar(TipoToken.IDENTIFICADOR, "log");
        this.esperar(TipoToken.SIMBOLO, "(");

        const argumentos = [];
        if (!this.coincide(TipoToken.SIMBOLO, ")")) {
            argumentos.push(this.parsearExpresion());
            while (this.coincide(TipoToken.SIMBOLO, ",")) {
                this.avanzar();
                argumentos.push(this.parsearExpresion());
            }
        }
        this.esperar(TipoToken.SIMBOLO, ")");
        this.esperar(TipoToken.SIMBOLO, ";");

        return { tipo: "ConsoleLog", argumentos, linea: inicio.linea };
    }

    parsearDeclaracion() {
        const tipoDecl = this.avanzar().valor;
        const nombre = this.esperar(TipoToken.IDENTIFICADOR);
        this.esperar(TipoToken.OPERADOR, "=");
        const valor = this.parsearExpresion();
        this.esperar(TipoToken.SIMBOLO, ";");
        return { tipo: "Declaracion", tipoDecl, nombre: nombre.valor, valor, linea: nombre.linea };
    }

    parsearAsignacion() {
        const nombre = this.esperar(TipoToken.IDENTIFICADOR);
        this.esperar(TipoToken.OPERADOR, "=");
        const valor = this.parsearExpresion();
        this.esperar(TipoToken.SIMBOLO, ";");
        return { tipo: "Asignacion", nombre: nombre.valor, valor, linea: nombre.linea };
    }

    parsearSi() {
        const inicio = this.esperar(TipoToken.PALABRA_CLAVE, "if");
        this.esperar(TipoToken.SIMBOLO, "(");
        const condicion = this.parsearExpresion();
        this.esperar(TipoToken.SIMBOLO, ")");
        const entonces = this.parsearBloque();

        let sino = null;
        if (this.coincide(TipoToken.PALABRA_CLAVE, "else")) {
            this.avanzar();
            sino = this.parsearBloque();
        }

        return { tipo: "Si", condicion, entonces, sino, linea: inicio.linea };
    }

    parsearMientras() {
        const inicio = this.esperar(TipoToken.PALABRA_CLAVE, "while");
        this.esperar(TipoToken.SIMBOLO, "(");
        const condicion = this.parsearExpresion();
        this.esperar(TipoToken.SIMBOLO, ")");
        const cuerpo = this.parsearBloque();
        return { tipo: "Mientras", condicion, cuerpo, linea: inicio.linea };
    }

    parsearFuncion() {
        const inicio = this.esperar(TipoToken.PALABRA_CLAVE, "function");
        const nombre = this.esperar(TipoToken.IDENTIFICADOR);
        this.esperar(TipoToken.SIMBOLO, "(");

        const parametros = [];
        if (!this.coincide(TipoToken.SIMBOLO, ")")) {
            parametros.push(this.esperar(TipoToken.IDENTIFICADOR).valor);
            while (this.coincide(TipoToken.SIMBOLO, ",")) {
                this.avanzar();
                parametros.push(this.esperar(TipoToken.IDENTIFICADOR).valor);
            }
        }

        this.esperar(TipoToken.SIMBOLO, ")");
        const cuerpo = this.parsearBloque();

        return { tipo: "Funcion", nombre: nombre.valor, parametros, cuerpo, linea: inicio.linea };
    }

    parsearRetorno() {
        const inicio = this.esperar(TipoToken.PALABRA_CLAVE, "return");
        let valor = null;
        if (!this.coincide(TipoToken.SIMBOLO, ";")) {
            valor = this.parsearExpresion();
        }
        this.esperar(TipoToken.SIMBOLO, ";");
        return { tipo: "Retorno", valor, linea: inicio.linea };
    }

    parsearBloque() {
        this.esperar(TipoToken.SIMBOLO, "{");
        const sentencias = [];
        while (!this.coincide(TipoToken.SIMBOLO, "}")) {
            if (this.coincide(TipoToken.EOF)) {
                const token = this.actual();
                throw new ErrorSintactico(`Bloque sin cerrar: se esperaba '}'`, token.linea, token.columna);
            }
            sentencias.push(this.parsearSentencia());
        }
        this.esperar(TipoToken.SIMBOLO, "}");
        return { tipo: "Bloque", cuerpo: sentencias };
    }

    parsearExpresion() {
        return this.parsearLogica();
    }

    parsearLogica() {
        let izq = this.parsearComparacion();
        while (this.coincide(TipoToken.OPERADOR, "&&") || this.coincide(TipoToken.OPERADOR, "||")) {
            const operador = this.avanzar().valor;
            const der = this.parsearComparacion();
            izq = { tipo: "OperacionBinaria", operador, izq, der };
        }
        return izq;
    }

    parsearComparacion() {
        let izq = this.parsearSuma();
        const operadoresComparacion = ["==", "!=", "<", ">", "<=", ">="];
        while (this.actual().tipo === TipoToken.OPERADOR && operadoresComparacion.includes(this.actual().valor)) {
            const operador = this.avanzar().valor;
            const der = this.parsearSuma();
            izq = { tipo: "OperacionBinaria", operador, izq, der };
        }
        return izq;
    }

    parsearSuma() {
        let izq = this.parsearTermino();
        while (this.coincide(TipoToken.OPERADOR, "+") || this.coincide(TipoToken.OPERADOR, "-")) {
            const operador = this.avanzar().valor;
            const der = this.parsearTermino();
            izq = { tipo: "OperacionBinaria", operador, izq, der };
        }
        return izq;
    }

    parsearTermino() {
        let izq = this.parsearFactor();
        while (this.coincide(TipoToken.OPERADOR, "*") || this.coincide(TipoToken.OPERADOR, "/")) {
            const operador = this.avanzar().valor;
            const der = this.parsearFactor();
            izq = { tipo: "OperacionBinaria", operador, izq, der };
        }
        return izq;
    }

    parsearFactor() {
        const token = this.actual();

        if (token.tipo === TipoToken.NUMERO) {
            this.avanzar();
            return { tipo: "Numero", valor: parseFloat(token.valor), linea: token.linea };
        }

        if (token.tipo === TipoToken.STRING) {
            this.avanzar();
            return { tipo: "Cadena", valor: token.valor.slice(1, -1), linea: token.linea };
        }

        if (token.tipo === TipoToken.PALABRA_CLAVE && (token.valor === "true" || token.valor === "false")) {
            this.avanzar();
            return { tipo: "Booleano", valor: token.valor === "true", linea: token.linea };
        }

        if (token.tipo === TipoToken.IDENTIFICADOR) {
            this.avanzar();
            if (this.coincide(TipoToken.SIMBOLO, "(")) {
                this.avanzar();
                const argumentos = [];
                if (!this.coincide(TipoToken.SIMBOLO, ")")) {
                    argumentos.push(this.parsearExpresion());
                    while (this.coincide(TipoToken.SIMBOLO, ",")) {
                        this.avanzar();
                        argumentos.push(this.parsearExpresion());
                    }
                }
                this.esperar(TipoToken.SIMBOLO, ")");
                return { tipo: "LlamadaFuncion", nombre: token.valor, argumentos, linea: token.linea };
            }
            return { tipo: "Identificador", nombre: token.valor, linea: token.linea };
        }

        if (token.tipo === TipoToken.SIMBOLO && token.valor === "(") {
            this.avanzar();
            const expr = this.parsearExpresion();
            this.esperar(TipoToken.SIMBOLO, ")");
            return expr;
        }

        throw new ErrorSintactico(
            `Se esperaba una expresión pero se encontró '${token.valor ?? "fin de archivo"}'`,
            token.linea,
            token.columna
        );
    }
}


// ============================================================
// ================ 3. ANALIZADOR SEMÁNTICO ====================
// Cindy Fernandez AnalizadorSemantico

class ErrorSemantico {
    constructor(mensaje, linea) {
        this.nombre = "ErrorSemantico";
        this.mensaje = mensaje;
        this.linea = linea;
    }
    toString() {
        return `ErrorSemantico: ${this.mensaje} (línea ${this.linea})`;
    }
}

class Scope {
    constructor(padre = null) {
        this.padre = padre;
        this.simbolos = new Map();
    }

    declarar(nombre, tipoDecl) {
        this.simbolos.set(nombre, { tipoDecl });
    }

    buscar(nombre) {
        if (this.simbolos.has(nombre)) return this.simbolos.get(nombre);
        if (this.padre) return this.padre.buscar(nombre);
        return null;
    }

    existeEnEsteScope(nombre) {
        return this.simbolos.has(nombre);
    }
}

class AnalizadorSemantico {
    constructor() {
        this.errores = [];
        this.funciones = new Map();
    }

    analizar(ast) {
        const scopeGlobal = new Scope();

        for (const sentencia of ast.cuerpo) {
            if (sentencia.tipo === "Funcion") {
                if (this.funciones.has(sentencia.nombre)) {
                    this.errores.push(new ErrorSemantico(`La función '${sentencia.nombre}' ya fue declarada`, sentencia.linea));
                } else {
                    this.funciones.set(sentencia.nombre, { numParametros: sentencia.parametros.length });
                }
            }
        }

        this.analizarBloqueEnScope(ast.cuerpo, scopeGlobal);
        return this.errores;
    }

    analizarBloqueEnScope(sentencias, scope) {
        for (const sentencia of sentencias) {
            this.analizarSentencia(sentencia, scope);
        }
    }

    analizarSentencia(nodo, scope) {
        switch (nodo.tipo) {
            case "Declaracion": {
                if (scope.existeEnEsteScope(nodo.nombre)) {
                    this.errores.push(new ErrorSemantico(`La variable '${nodo.nombre}' ya fue declarada en este alcance`, nodo.linea));
                } else {
                    scope.declarar(nodo.nombre, nodo.tipoDecl);
                }
                this.analizarExpresion(nodo.valor, scope);
                break;
            }
            case "Asignacion": {
                const simbolo = scope.buscar(nodo.nombre);
                if (!simbolo) {
                    this.errores.push(new ErrorSemantico(`La variable '${nodo.nombre}' no ha sido declarada`, nodo.linea));
                } else if (simbolo.tipoDecl === "const") {
                    this.errores.push(new ErrorSemantico(`No se puede reasignar '${nodo.nombre}', fue declarada como 'const'`, nodo.linea));
                }
                this.analizarExpresion(nodo.valor, scope);
                break;
            }
            case "Si": {
                this.analizarExpresion(nodo.condicion, scope);
                this.analizarBloqueEnScope(nodo.entonces.cuerpo, new Scope(scope));
                if (nodo.sino) this.analizarBloqueEnScope(nodo.sino.cuerpo, new Scope(scope));
                break;
            }
            case "Mientras": {
                this.analizarExpresion(nodo.condicion, scope);
                this.analizarBloqueEnScope(nodo.cuerpo.cuerpo, new Scope(scope));
                break;
            }
            case "Funcion": {
                const scopeFuncion = new Scope(scope);
                for (const parametro of nodo.parametros) {
                    scopeFuncion.declarar(parametro, "param");
                }
                this.analizarBloqueEnScope(nodo.cuerpo.cuerpo, scopeFuncion);
                break;
            }
            case "Retorno": {
                if (nodo.valor) this.analizarExpresion(nodo.valor, scope);
                break;
            }
            case "ConsoleLog": {
                for (const argumento of nodo.argumentos) {
                    this.analizarExpresion(argumento, scope);
                }
                break;
            }
            default:
                break;
        }
    }

    analizarExpresion(nodo, scope) {
        if (!nodo) return;
        switch (nodo.tipo) {
            case "Identificador": {
                if (!scope.buscar(nodo.nombre)) {
                    this.errores.push(new ErrorSemantico(`La variable '${nodo.nombre}' no ha sido declarada`, nodo.linea));
                }
                break;
            }
            case "LlamadaFuncion": {
                const funcion = this.funciones.get(nodo.nombre);
                if (!funcion) {
                    this.errores.push(new ErrorSemantico(`La función '${nodo.nombre}' no ha sido declarada`, nodo.linea));
                } else if (funcion.numParametros !== nodo.argumentos.length) {
                    this.errores.push(new ErrorSemantico(
                        `La función '${nodo.nombre}' espera ${funcion.numParametros} argumento(s) pero se le pasaron ${nodo.argumentos.length}`,
                        nodo.linea
                    ));
                }
                for (const argumento of nodo.argumentos) {
                    this.analizarExpresion(argumento, scope);
                }
                break;
            }
            case "OperacionBinaria": {
                this.analizarExpresion(nodo.izq, scope);
                this.analizarExpresion(nodo.der, scope);
                break;
            }
            default:
                break;
        }
    }
}


// ============================================================
// ================ 4. INTÉRPRETE (ejecución) ==================
// ------------------------------------------------------------
// Recorre el AST y lo EJECUTA de verdad: evalúa expresiones,
// corre condicionales y ciclos, llama funciones y ejecuta
// console.log(). Solo se ejecuta si el código pasó las 3
// etapas anteriores sin errores.
// Cendy Madrid- Intérprete

const LIMITE_ITERACIONES_WHILE = 100000;

class ErrorEjecucion extends Error {
    constructor(mensaje, linea) {
        super(mensaje);
        this.nombre = "ErrorEjecucion";
        this.linea = linea;
    }
}

// Señal interna usada para "salir" de una función al llegar a un return
class SenalRetorno {
    constructor(valor) {
        this.valor = valor;
    }
}

class Entorno {
    constructor(padre = null) {
        this.padre = padre;
        this.valores = new Map(); // nombre -> { valor, tipoDecl }
    }

    declarar(nombre, valor, tipoDecl) {
        this.valores.set(nombre, { valor, tipoDecl });
    }

    obtener(nombre) {
        if (this.valores.has(nombre)) return this.valores.get(nombre).valor;
        if (this.padre) return this.padre.obtener(nombre);
        return undefined;
    }

    // Encuentra el entorno donde la variable fue declarada y actualiza ahí
    asignar(nombre, valor) {
        if (this.valores.has(nombre)) {
            this.valores.get(nombre).valor = valor;
            return;
        }
        if (this.padre) {
            this.padre.asignar(nombre, valor);
            return;
        }
    }
}

class Interprete {
    constructor() {
        this.salida = []; // acumula lo impreso por console.log
        this.funciones = new Map(); // nombre -> nodo Funcion
    }

    ejecutar(ast) {
        const entornoGlobal = new Entorno();

        // Registrar funciones primero (para poder llamarlas sin importar el orden)
        for (const sentencia of ast.cuerpo) {
            if (sentencia.tipo === "Funcion") {
                this.funciones.set(sentencia.nombre, sentencia);
            }
        }

        for (const sentencia of ast.cuerpo) {
            if (sentencia.tipo === "Funcion") continue; // ya registrada arriba
            this.ejecutarSentencia(sentencia, entornoGlobal);
        }

        return this.salida;
    }

    ejecutarBloque(sentencias, entorno) {
        for (const sentencia of sentencias) {
            const resultado = this.ejecutarSentencia(sentencia, entorno);
            if (resultado instanceof SenalRetorno) return resultado;
        }
        return null;
    }

    ejecutarSentencia(nodo, entorno) {
        switch (nodo.tipo) {
            case "Declaracion": {
                const valor = this.evaluar(nodo.valor, entorno);
                entorno.declarar(nodo.nombre, valor, nodo.tipoDecl);
                return null;
            }

            case "Asignacion": {
                const valor = this.evaluar(nodo.valor, entorno);
                entorno.asignar(nodo.nombre, valor);
                return null;
            }

            case "Si": {
                const condicion = this.evaluar(nodo.condicion, entorno);
                if (condicion) {
                    return this.ejecutarBloque(nodo.entonces.cuerpo, new Entorno(entorno));
                } else if (nodo.sino) {
                    return this.ejecutarBloque(nodo.sino.cuerpo, new Entorno(entorno));
                }
                return null;
            }

            case "Mientras": {
                let iteraciones = 0;
                while (this.evaluar(nodo.condicion, entorno)) {
                    iteraciones++;
                    if (iteraciones > LIMITE_ITERACIONES_WHILE) {
                        throw new ErrorEjecucion(
                            `El ciclo 'while' superó ${LIMITE_ITERACIONES_WHILE} iteraciones (posible bucle infinito). Ejecución detenida.`,
                            nodo.linea
                        );
                    }
                    const resultado = this.ejecutarBloque(nodo.cuerpo.cuerpo, new Entorno(entorno));
                    if (resultado instanceof SenalRetorno) return resultado;
                }
                return null;
            }

            case "Retorno": {
                const valor = nodo.valor ? this.evaluar(nodo.valor, entorno) : undefined;
                return new SenalRetorno(valor);
            }

            case "ConsoleLog": {
                const valores = nodo.argumentos.map(arg => this.evaluar(arg, entorno));
                this.salida.push(valores.map(v => String(v)).join(" "));
                return null;
            }

            case "Funcion":
                return null; // ya se registró antes de ejecutar

            default:
                return null;
        }
    }

    evaluar(nodo, entorno) {
        switch (nodo.tipo) {
            case "Numero":
            case "Cadena":
            case "Booleano":
                return nodo.valor;

            case "Identificador": {
                const valor = entorno.obtener(nodo.nombre);
                if (valor === undefined) {
                    throw new ErrorEjecucion(`La variable '${nodo.nombre}' no tiene un valor asignado`, nodo.linea);
                }
                return valor;
            }

            case "LlamadaFuncion": {
                const funcionNodo = this.funciones.get(nodo.nombre);
                if (!funcionNodo) {
                    throw new ErrorEjecucion(`La función '${nodo.nombre}' no existe`, nodo.linea);
                }
                const entornoFuncion = new Entorno();
                funcionNodo.parametros.forEach((parametro, i) => {
                    const valorArgumento = this.evaluar(nodo.argumentos[i], entorno);
                    entornoFuncion.declarar(parametro, valorArgumento, "param");
                });
                const resultado = this.ejecutarBloque(funcionNodo.cuerpo.cuerpo, entornoFuncion);
                return resultado instanceof SenalRetorno ? resultado.valor : undefined;
            }

            case "OperacionBinaria": {
                const izq = this.evaluar(nodo.izq, entorno);
                const der = this.evaluar(nodo.der, entorno);
                switch (nodo.operador) {
                    case "+": return izq + der; // funciona para números y para concatenar strings
                    case "-": return izq - der;
                    case "*": return izq * der;
                    case "/": return izq / der;
                    case "==": return izq === der;
                    case "!=": return izq !== der;
                    case "<": return izq < der;
                    case ">": return izq > der;
                    case "<=": return izq <= der;
                    case ">=": return izq >= der;
                    case "&&": return izq && der;
                    case "||": return izq || der;
                    default:
                        throw new ErrorEjecucion(`Operador no soportado: '${nodo.operador}'`, nodo.linea);
                }
            }

            default:
                return undefined;
        }
    }
}


// ============================================================
// ============ 5. FUNCIÓN QUE UNE TODO (compilar) ============
// Cendy Madrid - compilar

function compilar(codigoFuente) {
    const resultado = {
        tokens: null,
        ast: null,
        erroresSemanticos: [],
        errorFatal: null, // error léxico o sintáctico: detiene el proceso
        salidaEjecucion: null,
        errorEjecucion: null
    };

    try {
        resultado.tokens = new Lexer(codigoFuente).tokenizar();
    } catch (e) {
        resultado.errorFatal = { etapa: "Léxico", mensaje: e.message, linea: e.linea, columna: e.columna };
        return resultado;
    }

    try {
        resultado.ast = new Parser(resultado.tokens).parsearPrograma();
    } catch (e) {
        resultado.errorFatal = { etapa: "Sintáctico", mensaje: e.message, linea: e.linea, columna: e.columna };
        return resultado;
    }

    resultado.erroresSemanticos = new AnalizadorSemantico().analizar(resultado.ast);

    // Solo se ejecuta el código si pasó las 3 etapas sin ningún error
    if (resultado.erroresSemanticos.length === 0) {
        try {
            resultado.salidaEjecucion = new Interprete().ejecutar(resultado.ast);
        } catch (e) {
            resultado.errorEjecucion = { mensaje: e.message, linea: e.linea };
        }
    }

    return resultado;
}


// ============================================================
// ============ 6. EJEMPLOS PRECARGADOS DE CÓDIGO =============
// Alex : ejemplos

const EJEMPLOS = {
    valido: `let x = 5;
if (x > 10) {
  x = x + 1;
} else {
  x = x - 1;
}
console.log(x);`,

    funcion: `function suma(a, b) {
  return a + b;
}
let resultado = suma(3, 4);
console.log(resultado);`,

    errorLexico: `let x = 5 @ 2;`,

    errorSintactico: `let x = 5
if (x > 10) {
  x = x + 1;
}`,

    errorSemantico: `let z = 1;
y = 10;
const w = 5;
w = 6;`,

    bucle: `let i = 0;
while (i < 5) {
  console.log(i);
  i = i + 1;
}`
};

// TEMA CLARO / OSCURO

function aplicarTema(tema) {
    document.body.setAttribute("data-tema", tema);
    localStorageSeguro("set", "tema-compilador", tema);
}

function localStorageSeguro(accion, clave, valor) {
    try {
        if (accion === "set") localStorage.setItem(clave, valor);
        if (accion === "get") return localStorage.getItem(clave);
    } catch (e) {
        return null;
    }
}

// ============================================================
// ================ 7. CONEXIÓN CON EL HTML ===================
// compañero 4: HTML

document.addEventListener("DOMContentLoaded", () => {
    const areaCodigo = document.getElementById("codigo-fuente");
    const botonCompilar = document.getElementById("btn-compilar");
    const salidaTokens = document.getElementById("salida-tokens");
    const salidaAst = document.getElementById("salida-ast");
    const salidaSemantico = document.getElementById("salida-semantico");
    const panelErrores = document.getElementById("errores");
    const botonTema = document.getElementById("btn-tema");
    const selectorEjemplos = document.getElementById("selector-ejemplos");
    const salidaEjecucion = document.getElementById("salida-ejecucion");

    // --- Tema: aplicar el guardado, o claro por defecto ---
    const temaGuardado = localStorageSeguro("get", "tema-compilador") || "claro";
    aplicarTema(temaGuardado);

    if (botonTema) {
        botonTema.addEventListener("click", () => {
            const temaActual = document.body.getAttribute("data-tema");
            const nuevoTema = temaActual === "oscuro" ? "claro" : "oscuro";
            aplicarTema(nuevoTema);
            botonTema.textContent = nuevoTema === "oscuro" ? "☀️ Modo claro" : "🌙 Modo oscuro";
        });
        botonTema.textContent = temaGuardado === "oscuro" ? "☀️ Modo claro" : "🌙 Modo oscuro";
    }

    // --- Selector de ejemplos ---
    if (selectorEjemplos) {
        selectorEjemplos.addEventListener("change", () => {
            const clave = selectorEjemplos.value;
            if (clave && EJEMPLOS[clave]) {
                areaCodigo.value = EJEMPLOS[clave];
            }
        });
    }

    botonCompilar.addEventListener("click", () => {
        const codigo = areaCodigo.value;
        const resultado = compilar(codigo);

        // Limpiar resultados anteriores
        salidaTokens.textContent = "";
        salidaAst.textContent = "";
        salidaSemantico.textContent = "";
        panelErrores.innerHTML = "";
        panelErrores.classList.add("oculto");
        if (salidaEjecucion) salidaEjecucion.textContent = "";

        if (resultado.errorFatal) {
            // Error léxico o sintáctico: no hay tokens/AST completos que mostrar,
            // y tampoco se ejecuta nada
            if (resultado.tokens) {
                salidaTokens.textContent = JSON.stringify(resultado.tokens, null, 2);
            }
            if (salidaEjecucion) salidaEjecucion.textContent = "(no se ejecutó: hay un error que corregir primero)";
            mostrarErrores([
                `[${resultado.errorFatal.etapa}] ${resultado.errorFatal.mensaje} (línea ${resultado.errorFatal.linea}, columna ${resultado.errorFatal.columna})`
            ]);
            return;
        }

        salidaTokens.textContent = JSON.stringify(resultado.tokens, null, 2);
        salidaAst.textContent = JSON.stringify(resultado.ast, null, 2);

        if (resultado.erroresSemanticos.length > 0) {
            salidaSemantico.textContent = "❌ Se encontraron errores (ver abajo)";
            if (salidaEjecucion) salidaEjecucion.textContent = "(no se ejecutó: hay un error que corregir primero)";
            mostrarErrores(resultado.erroresSemanticos.map(e => `[Semántico] ${e.mensaje} (línea ${e.linea})`));
            return;
        }

        salidaSemantico.textContent = "✅ Sin errores semánticos";

        // --- Mostrar el resultado de la ejecución ---
        if (salidaEjecucion) {
            if (resultado.errorEjecucion) {
                salidaEjecucion.textContent = "";
                mostrarErrores([`[Ejecución] ${resultado.errorEjecucion.mensaje} (línea ${resultado.errorEjecucion.linea})`]);
            } else if (resultado.salidaEjecucion.length === 0) {
                salidaEjecucion.textContent = "(el código se ejecutó correctamente, pero no tiene console.log() para mostrar salida)";
            } else {
                salidaEjecucion.textContent = resultado.salidaEjecucion.join("\n");
            }
        }
    });

    function mostrarErrores(listaMensajes) {
        panelErrores.classList.remove("oculto");
        const titulo = document.createElement("h2");
        titulo.textContent = "Errores encontrados";
        const lista = document.createElement("ul");
        listaMensajes.forEach(msg => {
            const item = document.createElement("li");
            item.textContent = msg;
            lista.appendChild(item);
        });
        panelErrores.appendChild(titulo);
        panelErrores.appendChild(lista);
    }
});