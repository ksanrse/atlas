//! `objects.list` read one object at a time. A library of notes is never held
//! as one JSON tree: each object goes to the caller and is gone before the next
//! one is parsed.
use super::{ops, Engine, EngineError, ErrorKind};
use serde::de::{DeserializeSeed, Deserializer, Error, IgnoredAny, MapAccess, SeqAccess, Visitor};
use serde_json::{json, Value};
use std::{
    fmt,
    io::{BufReader, Read},
};

const NOT_AN_ARRAY: &str = "objects.list did not return an array";

impl Engine {
    /// Hands every listed object of `type_id` to `each`; an error from `each`
    /// stops the reading and closes the connection. `Ok` means the whole answer
    /// arrived and the Engine called it good. Anything collected before an
    /// `Err` is a part of the list and must be dropped, or the missing objects
    /// would look deleted.
    pub(super) fn list(
        &self,
        type_id: &str,
        each: impl FnMut(Value) -> Result<(), EngineError>,
    ) -> Result<(), EngineError> {
        self.list_where(json!({"typeId": type_id}), each)
    }

    /// The same for any objects `objects.list` can be asked for.
    pub(super) fn list_where(
        &self,
        params: Value,
        each: impl FnMut(Value) -> Result<(), EngineError>,
    ) -> Result<(), EngineError> {
        let answer = self.post(&self.lists, ops::OBJECTS_LIST, params)?;
        read(answer.into_reader(), each)
    }
}

pub(super) fn read(
    body: impl Read,
    each: impl FnMut(Value) -> Result<(), EngineError>,
) -> Result<(), EngineError> {
    let mut refused = None;
    let mut json = serde_json::Deserializer::from_reader(BufReader::new(body));
    let answer = json
        .deserialize_map(Answer {
            each,
            refused: &mut refused,
        })
        .and_then(|end| json.end().map(|()| end));
    if let Some(error) = refused {
        return Err(error);
    }
    let end = answer
        .map_err(|e| EngineError::local(ErrorKind::Transport, format!("response not json: {e}")))?;
    if end.ok != true {
        return Err(EngineError::engine(end.error.as_str().unwrap_or("unknown")));
    }
    match end.data {
        Some(Data::Read) => Ok(()),
        Some(Data::NotAnArray) => Err(EngineError::local(ErrorKind::InvalidRequest, NOT_AN_ARRAY)),
        None => Err(EngineError::local(
            ErrorKind::Transport,
            "response missing `data`",
        )),
    }
}

enum Data {
    Read,
    NotAnArray,
}

/// What the answer said around the objects. `ok` may come after `data`, so it
/// is judged once everything is read.
#[derive(Default)]
struct End {
    ok: Value,
    error: Value,
    data: Option<Data>,
}

struct Answer<'a, F> {
    each: F,
    refused: &'a mut Option<EngineError>,
}

impl<'de, F: FnMut(Value) -> Result<(), EngineError>> Visitor<'de> for Answer<'_, F> {
    type Value = End;

    fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str("an Engine answer")
    }

    fn visit_map<A: MapAccess<'de>>(mut self, mut map: A) -> Result<End, A::Error> {
        let mut end = End::default();
        while let Some(key) = map.next_key::<String>()? {
            match key.as_str() {
                "ok" => end.ok = map.next_value()?,
                "error" => end.error = map.next_value()?,
                // Two lists in one answer: neither can be trusted.
                "data" if end.data.is_some() => return Err(A::Error::duplicate_field("data")),
                "data" => {
                    end.data = Some(map.next_value_seed(Objects {
                        each: &mut self.each,
                        refused: self.refused,
                    })?)
                }
                _ => {
                    map.next_value::<IgnoredAny>()?;
                }
            }
        }
        Ok(end)
    }
}

struct Objects<'a, F> {
    each: &'a mut F,
    refused: &'a mut Option<EngineError>,
}

impl<'de, F: FnMut(Value) -> Result<(), EngineError>> DeserializeSeed<'de> for Objects<'_, F> {
    type Value = Data;

    fn deserialize<D: Deserializer<'de>>(self, data: D) -> Result<Data, D::Error> {
        data.deserialize_any(self)
    }
}

/// Everything but an array is read past, not failed on: a refusal may carry
/// `"data": null`, and its own code has to reach the person.
impl<'de, F: FnMut(Value) -> Result<(), EngineError>> Visitor<'de> for Objects<'_, F> {
    type Value = Data;

    fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str("a list of objects")
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Data, A::Error> {
        while let Some(object) = seq.next_element()? {
            if let Err(error) = (self.each)(object) {
                *self.refused = Some(error);
                return Err(A::Error::custom("stopped"));
            }
        }
        Ok(Data::Read)
    }

    fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Data, A::Error> {
        while map.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() {}
        Ok(Data::NotAnArray)
    }

    fn visit_unit<E>(self) -> Result<Data, E> {
        Ok(Data::NotAnArray)
    }

    fn visit_bool<E>(self, _: bool) -> Result<Data, E> {
        Ok(Data::NotAnArray)
    }

    fn visit_i64<E>(self, _: i64) -> Result<Data, E> {
        Ok(Data::NotAnArray)
    }

    fn visit_u64<E>(self, _: u64) -> Result<Data, E> {
        Ok(Data::NotAnArray)
    }

    fn visit_f64<E>(self, _: f64) -> Result<Data, E> {
        Ok(Data::NotAnArray)
    }

    fn visit_str<E>(self, _: &str) -> Result<Data, E> {
        Ok(Data::NotAnArray)
    }
}
