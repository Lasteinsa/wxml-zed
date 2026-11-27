(comment) @comment

(identifier) @variable
(property_identifier) @property

(function_declaration
  name: (identifier) @function)
(method_definition
  name: (property_identifier) @function.method)
(call_expression
  function: (identifier) @function)
(call_expression
  function: (member_expression
    property: (property_identifier) @function.method))

(string) @string
(template_string) @string
(escape_sequence) @string.escape
(regex) @string.regex
(number) @number

[
  (true)
  (false)
  (null)
  (undefined)
] @constant.builtin

[
  "break"
  "case"
  "catch"
  "const"
  "continue"
  "default"
  "delete"
  "do"
  "else"
  "finally"
  "for"
  "function"
  "if"
  "in"
  "instanceof"
  "let"
  "new"
  "of"
  "return"
  "switch"
  "throw"
  "try"
  "typeof"
  "var"
  "void"
  "while"
] @keyword

[
  "("
  ")"
  "["
  "]"
  "{"
  "}"
] @punctuation.bracket

[
  ";"
  "."
  ","
  ":"
] @punctuation.delimiter

[
  "="
  "+"
  "-"
  "*"
  "/"
  "%"
  "=="
  "==="
  "!="
  "!=="
  "<"
  "<="
  ">"
  ">="
  "&&"
  "||"
  "!"
  "?"
  "=>"
] @operator
