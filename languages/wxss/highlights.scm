(comment) @comment

(tag_name) @tag
(class_name) @type
(id_name) @constant
(property_name) @property
(feature_name) @property
(attribute_name) @property

(plain_value) @constant
(string_value) @string
(color_value) @number
(integer_value) @number
(float_value) @number
(unit) @type

(function_name) @function
(important) @keyword

[
  "@import"
  "@media"
  "@charset"
  "@namespace"
  "@supports"
  "@keyframes"
  (at_keyword)
  (to)
  (from)
] @keyword

[
  "::"
  ":"
  "."
  "#"
] @punctuation.special

[
  "{"
  "}"
  "("
  ")"
  "["
  "]"
] @punctuation.bracket

[
  ";"
  ","
] @punctuation.delimiter

[
  ">"
  "+"
  "~"
  "="
  "^="
  "|="
  "~="
  "$="
  "*="
  "*"
] @operator
