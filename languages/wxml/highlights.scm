(comment) @comment

(document) @none
(element) @none
(start_tag) @none
(end_tag) @none
(self_closing_tag) @none

(tag_name) @tag

((tag_name) @keyword
 (#any-of? @keyword "wxs" "template" "import" "include" "slot" "block"))

(attribute) @none
(attribute_name) @property
(attribute_value) @string
(quoted_attribute_value) @string
(entity) @string.escape
(text) @text.literal
(raw_text) @embedded

(interpolation) @punctuation.special
(expression) @embedded

(import_statement) @preproc
(include_statement) @preproc

(template_element) @none
(template_start_tag) @none
(template_end_tag) @none
(slot_element) @none
(slot_start_tag) @none
(slot_end_tag) @none
(block_element) @none
(block_start_tag) @none
(block_end_tag) @none
(wxs_element) @none
(wxs_start_tag) @none
(wxs_end_tag) @none

((attribute_name) @emphasis.strong
 (#match? @emphasis.strong "^wx:"))

((attribute_name) @emphasis.strong
 (#match? @emphasis.strong "^(bind|catch|mut-bind):?"))

((attribute_name) @emphasis.strong
 (#match? @emphasis.strong "^(model:|mark:|data-)"))

((attribute_name) @property.special
 (#any-of? @property.special "slot" "is" "module" "src"))

"<" @punctuation.bracket
">" @punctuation.bracket
"</" @punctuation.bracket
"/>" @punctuation.bracket
"=" @operator

"\"" @punctuation.delimiter
"'" @punctuation.delimiter
